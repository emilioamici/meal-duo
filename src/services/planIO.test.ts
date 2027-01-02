import { describe, expect, it, vi } from 'vitest'
import { applyImport, exportPlan, parseDayName, parsePlanJson, planTemplate } from './planIO'
import { mergeDatabases } from './merge'
import { parseDb } from './dbSchema'
import { dayPlan, hasOverride, weekState } from './planning'
import { currentWeekStart, dateOfDay, shiftWeek } from '../lib/weeks'
import { createDemoDb } from '../data/demo'
import { fixtureDb, put } from '../test-helpers'
import { clearWeekPlan, removeOverride, setMealDone, setPlanEndDate, setPlanMode, setVariant, upsertItem } from './dbOps'
import { variantsOf } from './variants'
import { buildShoppingList } from './shoppingListEngine'

describe('parsePlanJson', () => {
  it('il tracciato vuoto e quello di esempio sono validi e fanno round-trip', () => {
    for (const kind of ['empty', 'example'] as const) {
      const r = parsePlanJson(JSON.stringify(planTemplate(kind)))
      expect(r.errors).toEqual([])
      expect(r.ok).toBe(true)
      expect(r.plan!.days).toHaveLength(7)
    }
    const ex = parsePlanJson(JSON.stringify(planTemplate('example')))
    expect(ex.plan!.days[0].flatMap((m) => m.items)).toHaveLength(9)
  })
  it('accetta giorni come oggetto, nomi inglesi/abbreviati e quantità con virgola', () => {
    const r = parsePlanJson(JSON.stringify({ days: { mon: { meals: [{ name: 'Pranzo', items: [{ name: 'Riso', quantity: '1,5', unit: 'KG' }] }] }, Mar: [{ name: 'Cena', items: [] }] } }))
    expect(r.ok).toBe(true)
    expect(r.plan!.days[0][0].items[0]).toEqual({ name: 'Riso', quantity: 1.5, unit: 'kg' })
    expect(r.plan!.days[1][0].name).toBe('Cena')
    expect(r.warnings.join()).toMatch(/non presenti/)
  })
  it('segnala errori con percorso preciso', () => {
    const r = parsePlanJson(JSON.stringify({ days: [{ day: 'Lunedì', meals: [{ name: 'Pranzo', items: [{ name: '', quantity: 1, unit: 'g' }, { name: 'Pasta', quantity: -5, unit: 'g' }, { name: 'X', quantity: 'abc' }] }] }, { day: 'Funday', meals: [] }] }))
    expect(r.ok).toBe(false)
    expect(r.errors.some((e) => e.includes('days[0].meals[0].items[0]'))).toBe(true)
    expect(r.errors.some((e) => e.includes('Pasta') && e.includes('maggiore di 0'))).toBe(true)
    expect(r.errors.some((e) => e.includes('Funday'))).toBe(true)
  })
  it('JSON non valido, radice errata, days mancante, giorno duplicato', () => {
    expect(parsePlanJson('{oops').errors[0]).toMatch(/JSON non valido/)
    expect(parsePlanJson('[]').ok).toBe(false)
    expect(parsePlanJson('{}').errors[0]).toMatch(/days/)
    expect(parsePlanJson(JSON.stringify({ days: [{ day: 'lun', meals: [] }, { day: 'Lunedì', meals: [] }] })).errors.join()).toMatch(/più volte/)
  })
  it('unità mancante → "g" con avviso', () => {
    const r = parsePlanJson(JSON.stringify({ days: [{ day: 'lun', meals: [{ name: 'P', items: [{ name: 'Pane', quantity: 50 }] }] }] }))
    expect(r.plan!.days[0][0].items[0].unit).toBe('g')
    expect(r.warnings.join()).toMatch(/unità mancante/)
  })
  it('parseDayName', () => {
    expect(parseDayName('Giovedì')).toBe(3)
    expect(parseDayName('sunday')).toBe(6)
    expect(parseDayName(2)).toBe(2)
    expect(parseDayName('xx')).toBeUndefined()
  })
})

describe('applyImport', () => {
  it('normalizza i nomi sul catalogo condiviso e crea solo gli alimenti nuovi', () => {
    const db = fixtureDb()
    const parsed = parsePlanJson(JSON.stringify({ days: [{ day: 'lun', meals: [{ name: 'Pranzo', items: [
      { name: 'RISO basmati', quantity: 80, unit: 'g' }, { name: 'uovo', quantity: 2, unit: 'pz' }, { name: 'Salmone', quantity: 150, unit: 'g' }, { name: 'salmone', quantity: 100, unit: 'g' },
    ] }] }] })).plan!
    const { db: out, report } = applyImport(db, 'a', parsed)
    expect(report.created).toEqual(['Salmone'])                 // una sola creazione, anche se citato due volte
    expect(report.matched).toEqual([{ from: 'uovo', to: 'Uova' }])
    expect(out.foodCatalog).toHaveLength(db.foodCatalog.length + 1)
    const l = buildShoppingList(out)
    expect(l.find((x) => x.name === 'Riso basmati')!.total).toBe(80)
    expect(l.find((x) => x.name === 'Salmone')!.total).toBe(250)
    expect(l.find((x) => x.name === 'Uova')!.total).toBe(2)
  })
  it('sostituisce solo il piano del membro scelto', () => {
    const db = createDemoDb()
    const parsed = parsePlanJson(JSON.stringify(planTemplate('empty'))).plan!
    const { db: out } = applyImport(db, 'mem_sara', parsed)
    expect(out.plans.mem_sara.days.every((d) => d.meals.every((m) => m.items.length === 0))).toBe(true)
    expect(out.plans.mem_emilio).toEqual(db.plans.mem_emilio)
  })
  it('export → import è l\'identità sulla spesa', () => {
    const db = createDemoDb()
    const exported = exportPlan(db, 'mem_emilio')
    const parsed = parsePlanJson(JSON.stringify(exported))
    expect(parsed.ok).toBe(true)
    const before = buildShoppingList(db, { excludedMemberIds: ['mem_sara'], excludedDays: [] })
    const { db: out, report } = applyImport(db, 'mem_emilio', parsed.plan!)
    expect(report.created).toEqual([])
    const after = buildShoppingList(out, { excludedMemberIds: ['mem_sara'], excludedDays: [] })
    expect(after.map((l) => [l.name, l.unit, l.total])).toEqual(before.map((l) => [l.name, l.unit, l.total]))
  })
})

describe('varianti nel JSON', () => {
  const withVariants = (variants: unknown, days: unknown = [{ day: 'lun', meals: [{ name: 'Pranzo', items: [{ name: 'Riso basmati', quantity: 80, unit: 'g' }] }] }]) => JSON.stringify({ days, variants })
  const pasta = { from: { name: 'Pasta', quantity: 100, unit: 'g' }, to: { name: 'Riso basmati', quantity: 120, unit: 'g' } }

  it('importa le varianti insieme al piano: 100 g di pasta = 120 g di riso, nei due sensi', () => {
    const parsed = parsePlanJson(withVariants([pasta]))
    expect(parsed.ok).toBe(true)
    const { db: out, report } = applyImport(fixtureDb(), 'a', parsed.plan!)
    expect(report.variants).toBe(1)
    expect(report.created).toEqual(['Pasta'])
    const riso = out.foodCatalog.find((f) => f.name === 'Riso basmati')!
    const pastaFood = out.foodCatalog.find((f) => f.name === 'Pasta')!
    expect(variantsOf(out, pastaFood.id)[0]).toMatchObject({ food: { id: riso.id }, ratio: 1.2 })
    expect(variantsOf(out, riso.id)[0].ratio).toBeCloseTo(100 / 120)
    expect(buildShoppingList(out).find((l) => l.name === 'Riso basmati')!.total).toBe(80) // il piano è stato importato
  })
  it('solo varianti: il piano del membro non si tocca', () => {
    const db = createDemoDb()
    const parsed = parsePlanJson(JSON.stringify({ variants: [{ from: { name: 'Farro', quantity: 100, unit: 'g' }, to: { name: 'Riso basmati', quantity: 110, unit: 'g' } }] }))
    expect(parsed.ok).toBe(true)
    expect(parsed.plan!.hasDays).toBe(false)
    const { db: out, report } = applyImport(db, 'mem_emilio', parsed.plan!)
    expect(report.variants).toBe(1)
    expect(out.plans.mem_emilio).toEqual(db.plans.mem_emilio)
  })
  it('le unità del file possono differire da quelle del catalogo (kg → g)', () => {
    const parsed = parsePlanJson(JSON.stringify({ variants: [{ from: { name: 'Riso basmati', quantity: 0.1, unit: 'kg' }, to: { name: 'Latte', quantity: 100, unit: 'ml' } }] }))
    expect(parsed.ok).toBe(true) // anche tra unità di natura diversa (g ↔ ml): il fattore è tra le unità dei due alimenti
    const ok2 = parsePlanJson(JSON.stringify({ variants: [{ from: { name: 'Riso basmati', quantity: 0.1, unit: 'kg' }, to: { name: 'Farro', quantity: 0.12, unit: 'kg' } }] }))
    const seeded = applyImport(fixtureDb(), 'a', parsePlanJson(JSON.stringify({ variants: [{ from: { name: 'Riso basmati', quantity: 1, unit: 'g' }, to: { name: 'Farro', quantity: 1, unit: 'g' } }] })).plan!).db // Farro nasce in g
    const { db: out } = applyImport(seeded, 'a', ok2.plan!)
    const riso = out.foodCatalog.find((f) => f.name === 'Riso basmati')!
    expect(riso.variants).toEqual([{ foodId: out.foodCatalog.find((f) => f.name === 'Farro')!.id, amount: 100, variantAmount: 120 }]) // salvate in g
  })
  it('un catalogo in pz non accetta una variante in g: viene saltata e segnalata', () => {
    const parsed = parsePlanJson(JSON.stringify({ variants: [{ from: { name: 'Uova', quantity: 100, unit: 'g' }, to: { name: 'Albume', quantity: 90, unit: 'g' } }] }))
    const { report, db } = applyImport(fixtureDb(), 'a', parsed.plan!)
    expect(report.variants).toBe(0)
    expect(report.variantsSkipped).toEqual(['Uova = Albume'])
    expect(db.foodCatalog.find((f) => f.name === 'Uova')!.variants).toBeUndefined()
  })
  it('unità diverse tra i due lati (1 pz di uova = 50 g di albume) sono valide e funzionano nei due sensi', () => {
    const base = fixtureDb() // Uova in pz
    const parsed = parsePlanJson(JSON.stringify({ variants: [{ from: { name: 'Uova', quantity: 1, unit: 'pz' }, to: { name: 'Albume', quantity: 50, unit: 'g' } }] }))
    expect(parsed.ok).toBe(true)
    expect(parsed.warnings).toEqual([])
    const { db: out, report } = applyImport(base, 'a', parsed.plan!)
    expect(report.variants).toBe(1)
    const uova = out.foodCatalog.find((f) => f.name === 'Uova')!
    const albume = out.foodCatalog.find((f) => f.name === 'Albume')!
    expect(variantsOf(out, uova.id)[0]).toMatchObject({ ratio: 50, unit: 'g' })
    expect(variantsOf(out, albume.id)[0]).toMatchObject({ ratio: 1 / 50, unit: 'pz' })
  })
  it('una variante sbagliata non blocca l\'import: viene saltata con un avviso e le altre entrano', () => {
    const r = parsePlanJson(JSON.stringify({ variants: [
      { from: { name: 'A', quantity: 1, unit: 'g' } },
      { from: { name: 'A', quantity: 0, unit: 'g' }, to: { name: 'B', quantity: 1, unit: 'g' } },
      { from: { name: 'Riso', quantity: 1, unit: 'g' }, to: { name: 'riso', quantity: 1, unit: 'g' } },
      { from: { name: 'Pasta', quantity: 100, unit: 'g' }, to: { name: 'Riso basmati', quantity: 120, unit: 'g' } },
    ] }))
    expect(r.ok).toBe(true)
    expect(r.plan!.variants).toHaveLength(1)
    const w = r.warnings.join('\n')
    expect(w).toMatch(/Variante saltata.*variants\[0\]\.to/)
    expect(w).toMatch(/variants\[1\]\.from.*maggiore di 0/)
    expect(w).toMatch(/variants\[2\].*se stesso/)
    expect(applyImport(fixtureDb(), 'a', r.plan!).report.variants).toBe(1)
    // un errore nel piano resta un errore
    expect(parsePlanJson(JSON.stringify({ days: [{ day: 'Funday', meals: [] }], variants: [] })).ok).toBe(false)
    expect(parsePlanJson(JSON.stringify({ days: [], variants: 'x' })).warnings.join()).toMatch(/array di varianti/)
    expect(parsePlanJson('{}').errors[0]).toMatch(/days/)
  })
  it('export → import conserva le varianti (round-trip)', () => {
    let db = setVariant(createDemoDb(), 'food_pasta', 'food_riso', 100, 120)
    const f = db.foodCatalog
    const [a, b] = [f[0], f[1]]
    db = setVariant(createDemoDb(), a.id, b.id, 100, 130)
    const exported = exportPlan(db, 'mem_emilio') as { variants: unknown[] }
    expect(exported.variants).toEqual([{ from: { name: a.name, quantity: 100, unit: a.unit }, to: { name: b.name, quantity: 130, unit: b.unit } }])
    const parsed = parsePlanJson(JSON.stringify(exported))
    const { db: out } = applyImport(createDemoDb(), 'mem_emilio', parsed.plan!)
    expect(out.foodCatalog.find((x) => x.id === a.id)!.variants).toEqual([{ foodId: b.id, amount: 100, variantAmount: 130 }])
  })
  it('il tracciato di esempio contiene una variante valida, quello vuoto una lista vuota', () => {
    const ex = parsePlanJson(JSON.stringify(planTemplate('example')))
    expect(ex.plan!.variants).toHaveLength(1)
    expect(parsePlanJson(JSON.stringify(planTemplate('empty'))).plan!.variants).toEqual([])
    expect(JSON.stringify(planTemplate('empty'))).toContain('variants')
  })
  it('aiPlanPrompt genera un prompt con il formato importabile e il nome del membro', async () => {
    const { aiPlanPrompt } = await import('./planIO')
    const p = aiPlanPrompt('Emilio')
    expect(p).toContain('"format": "meal-duo-plan"')
    expect(p).toContain('"member": "Emilio"')
    const jsonStart = p.indexOf('{\n')
    const jsonEnd = p.lastIndexOf('}') + 1
    expect(parsePlanJson(p.slice(jsonStart, jsonEnd)).ok).toBe(true)
  })
})

describe('date precise e scelta della settimana', () => {
  const W0 = currentWeekStart(), W1 = shiftWeek(W0, 1), W2 = shiftWeek(W0, 2)
  const meals = (q: number) => [{ name: 'Pranzo', items: [{ name: 'Riso basmati', quantity: q, unit: 'g' }] }]
  const parse = (o: unknown) => parsePlanJson(JSON.stringify(o))
  const plan = (o: unknown) => { const r = parse(o); expect(r.errors).toEqual([]); return r.plan! }
  const qty = (db: ReturnType<typeof fixtureDb>, w: string, d: 0 | 1 | 2 | 6) => dayPlan(db, 'a', w, d)?.meals.flatMap((m) => m.items.map((i) => i.quantity))
  const base = () => put(put(fixtureDb(), 'a', 0, 'riso', 10, 'g'), 'a', 1, 'riso', 11, 'g')

  it('legge "date" sui giorni (array o chiavi) e "week" in cima al file', () => {
    expect(plan({ days: [{ date: '2027-01-12', meals: meals(1) }, { day: 'Lunedì', date: '2027-01-04', meals: meals(2) }] }).dated.map((d) => d.date)).toEqual(['2027-01-04', '2027-01-12'])
    expect(plan({ days: { '2027-01-05': { meals: meals(1) } } }).dated[0].date).toBe('2027-01-05')
    expect(plan({ week: '2027-01-07', days: [{ day: 'Lunedì', meals: [] }, { day: 'dom', meals: [] }] }).dated.map((d) => d.date)).toEqual(['2027-01-04', '2027-01-10'])
    expect(plan({ days: [{ day: 'Lunedì', meals: [] }] }).dated).toEqual([])
  })
  it('segnala date sbagliate, incoerenti, mancanti o ripetute', () => {
    expect(parse({ days: [{ date: '05/01/2027', meals: [] }] }).errors.join()).toMatch(/days\[0\]: data non valida/)
    expect(parse({ days: [{ date: '2027-02-30', meals: [] }] }).ok).toBe(false)
    expect(parse({ week: 'prossima', days: [{ day: 'lun', meals: [] }] }).errors.join()).toMatch(/"week"/)
    expect(parse({ days: [{ day: 'Lunedì', date: '2027-01-05', meals: [] }] }).errors.join()).toMatch(/è Martedì, non Lunedì/)
    expect(parse({ days: [{ date: '2027-01-05', meals: [] }, { day: 'Lunedì', meals: [] }] }).errors.join()).toMatch(/manca "date"/)
    expect(parse({ days: [{ date: '2027-01-05', meals: [] }, { date: '2027-01-05', meals: [] }] }).errors.join()).toMatch(/più volte/)
  })
  it('piano ricorrente: cambiano solo le date del file, non questa settimana né le altre', () => {
    const db = base()
    const out = applyImport(db, 'a', plan({ days: [{ date: dateOfDay(W1, 0), meals: meals(99) }, { date: dateOfDay(W2, 1), meals: meals(77) }] })).db
    expect(out.plans).toEqual(db.plans)
    expect([qty(out, W0, 0), qty(out, W0, 1)]).toEqual([[10], [11]])
    expect([qty(out, W1, 0), qty(out, W1, 1)]).toEqual([[99], [11]])
    expect([qty(out, W2, 0), qty(out, W2, 1)]).toEqual([[10], [77]])
    expect(qty(out, shiftWeek(W0, 3), 0)).toEqual([10])
  })
  it('una alla volta: cambiano solo le date del file, gli altri giorni della settimana restano', () => {
    let db = applyImport(setPlanMode(base(), 'a', 'weekly'), 'a', plan({ days: [{ day: 'lun', meals: meals(1) }, { day: 'mar', meals: meals(2) }] }), W1).db
    db = applyImport(db, 'a', plan({ days: [{ date: dateOfDay(W1, 1), meals: meals(5) }] })).db
    expect([qty(db, W1, 0), qty(db, W1, 1)]).toEqual([[1], [5]])
    expect(weekState(db, 'a', W0)).toBe('no-week-plan')
  })
  it('file senza date: nella settimana scelta, oppure (come sempre) sul piano ricorrente', () => {
    const p = plan({ days: [{ day: 'lun', meals: meals(50) }] })
    const one = applyImport(base(), 'a', p, W1).db
    expect([qty(one, W0, 0), qty(one, W1, 0), qty(one, W1, 1), qty(one, W2, 0)]).toEqual([[10], [50], [], [10]])
    const all = applyImport(one, 'a', p).db
    expect([qty(all, W0, 0), qty(all, W0, 1), qty(all, W2, 0)]).toEqual([[50], [], [50]])
  })
  it('i pasti già completati in questa settimana restano completati', () => {
    const db = base()
    const meal = dayPlan(db, 'a', W0, 0)!.meals[2].id
    const done = setMealDone(db, 'a', 0, meal, true, W0)
    const out = applyImport(done, 'a', plan({ days: [{ date: dateOfDay(W0, 6), meals: meals(3) }] })).db
    expect(dayPlan(out, 'a', W0, 0)!.meals[2].id).toBe(meal)
  })
  it('le modifiche a quella settimana non toccano il ricorrente, e si può tornare indietro', () => {
    const db = applyImport(base(), 'a', plan({ days: [{ date: dateOfDay(W1, 0), meals: meals(99) }] })).db
    const edited = upsertItem(db, 'a', 1, dayPlan(db, 'a', W1, 1)!.meals[2].id, { id: 'n', foodId: 'riso', quantity: 5, unit: 'g' }, W1)
    expect([qty(edited, W1, 1), qty(edited, W0, 1)]).toEqual([[11, 5], [11]])
    vi.useFakeTimers({ now: Date.now() + 1000 }) // dopo la modifica: nel merge vince la più recente
    const back = removeOverride(edited, 'a', W1)
    vi.useRealTimers()
    expect(hasOverride(back, 'a', W1)).toBe(false)
    expect(qty(back, W1, 0)).toEqual([10])
    expect(qty(mergeDatabases(edited, back), W1, 0)).toEqual([10])
    expect([qty(clearWeekPlan(db, 'a', W1), W1, 0), qty(clearWeekPlan(db, 'a', W1), W0, 0)]).toEqual([[], [10]])
    expect(qty(clearWeekPlan(db, 'a', W1, true), W2, 0)).toEqual([])
  })
  it('vale anche dopo la data di fine, senza far tornare i pasti scaduti', () => {
    const db = applyImport(setPlanEndDate(base(), 'a', dateOfDay(W0, 6)), 'a', plan({ days: [{ date: dateOfDay(W1, 0), meals: meals(99) }] })).db
    expect([weekState(db, 'a', W1), weekState(db, 'a', W2)]).toEqual(['ok', 'ended'])
    expect([qty(db, W1, 0), qty(db, W1, 1)]).toEqual([[99], []])
  })
  it('un vecchio piano rimasto da «una alla volta» non riemerge; il segno sopravvive a salvataggio e merge', () => {
    const old = setPlanMode(applyImport(setPlanMode(base(), 'a', 'weekly'), 'a', plan({ days: [{ day: 'mar', meals: meals(1) }] }), W1).db, 'a', 'recurring')
    expect(qty(old, W1, 1)).toEqual([11])
    const out = parseDb(JSON.parse(JSON.stringify(applyImport(old, 'a', plan({ days: [{ date: dateOfDay(W1, 0), meals: meals(99) }] })).db)))!
    expect([qty(out, W1, 0), qty(out, W1, 1)]).toEqual([[99], [11]])
    // una versione vecchia dell'app riscrive lo stesso record senza il segno
    const k = `a|${W1}`, stripped = { ...out, weekPlans: { ...out.weekPlans, [k]: { ...out.weekPlans[k], override: undefined } } }
    expect(hasOverride(mergeDatabases(out, stripped), 'a', W1)).toBe(true)
    expect(hasOverride(mergeDatabases(stripped, out), 'a', W1)).toBe(true)
  })
})
