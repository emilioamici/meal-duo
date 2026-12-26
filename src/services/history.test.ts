import { describe, expect, it } from 'vitest'
import { fixtureDb, put } from '../test-helpers'
import { setMealDone, setPlanMode, setPlanEndDate, copyIntoWeek, startEmptyWeek, upsertItem, removeItem } from './dbOps'
import { foodTotals, historyBetween } from './history'
import { dayPlan, planRecord, planSettings, weekState, plannedWeeks } from './planning'
import { addDays, currentWeekStart, shiftWeek, todayIso } from '../lib/weeks'
import { mergeDatabases, sameState } from './merge'
import { parseDb } from './dbSchema'
import { buildShoppingList } from './shoppingListEngine'
import type { AppDatabase } from '../types'

const WEEK = currentWeekStart()
const base = (): AppDatabase => put(put(fixtureDb(), 'a', 0, 'riso', 90, 'g'), 'a', 0, 'latte', 200, 'ml', 0)
const mealId = (db: AppDatabase, meal = 2) => db.plans.a.days[0].meals[meal].id

describe('piano ricorrente e piano settimana per settimana', () => {
  it('di base il piano è ricorrente e vale per qualunque settimana', () => {
    const db = base()
    expect(planSettings(db, 'a')).toEqual({ mode: 'recurring' })
    expect(dayPlan(db, 'a', WEEK, 0)?.meals[2].items).toHaveLength(1)
    expect(dayPlan(db, 'a', shiftWeek(WEEK, 30), 0)?.meals[2].items).toHaveLength(1)
    expect(weekState(db, 'a', WEEK)).toBe('ok')
  })
  it('la data di fine è compresa e vale giorno per giorno: una settimana può essere valida a metà', () => {
    const wk = '2026-11-23'                                            // lunedì
    const db = setPlanEndDate(base(), 'a', '2026-11-25')               // fino a mercoledì compreso
    expect(dayPlan(db, 'a', wk, 2)).toBeDefined()                      // mercoledì: ultimo giorno, vale
    expect(dayPlan(db, 'a', wk, 3)).toBeUndefined()                    // giovedì: terminato
    expect(weekState(db, 'a', wk)).toBe('ok')
    expect(weekState(db, 'a', '2026-11-30')).toBe('ended')
    expect(weekState(db, 'a', '2026-11-16')).toBe('ok')                // prima della fine
    expect(planSettings(setPlanEndDate(db, 'a', null), 'a').endDate).toBeUndefined()
  })
  it('la fine toglie i giorni successivi anche dalla spesa', () => {
    const wk = '2026-11-23'
    const db = put(setPlanEndDate(base(), 'a', '2026-11-23'), 'a', 3, 'riso', 50, 'g')
    expect(buildShoppingList(db, undefined, false, wk).find((l) => l.name === 'Riso basmati')!.total).toBe(90)   // solo lunedì
    expect(buildShoppingList(db, undefined, false, '2026-11-30')).toEqual([])
  })
  it('modalità settimanale: senza piano per la settimana non c\'è nulla; il piano ricorrente non sparisce passando da una modalità all\'altra', () => {
    let db = setPlanMode(base(), 'a', 'weekly')
    expect(weekState(db, 'a', WEEK)).toBe('no-week-plan')
    expect(dayPlan(db, 'a', WEEK, 0)).toBeUndefined()
    expect(buildShoppingList(db, undefined, false, WEEK)).toEqual([])
    db = copyIntoWeek(db, 'a', 'template', WEEK)                         // parte dal piano ricorrente
    expect(dayPlan(db, 'a', WEEK, 0)?.meals[2].items).toHaveLength(1)
    expect(db.plans.a.days[0].meals[2].items).toHaveLength(1)            // la settimana tipo è intatta
    db = setPlanMode(db, 'a', 'recurring')
    expect(dayPlan(db, 'a', shiftWeek(WEEK, 3), 0)?.meals[2].items).toHaveLength(1)
    expect(plannedWeeks(db, 'a')).toEqual([WEEK])                       // e il piano della settimana è ancora lì
  })
  it('le modifiche vanno nel piano che vale: in modalità settimanale solo in quella settimana, e copiare crea id nuovi', () => {
    let db = setPlanMode(base(), 'a', 'weekly')
    db = copyIntoWeek(db, 'a', 'template', WEEK)
    const nextWeek = shiftWeek(WEEK, 1)
    db = copyIntoWeek(db, 'a', WEEK, nextWeek)
    const item = planRecord(db, 'a', nextWeek)!.days[0].meals[2].items[0]
    expect(item.id).not.toBe(planRecord(db, 'a', WEEK)!.days[0].meals[2].items[0].id)
    db = removeItem(db, 'a', 0, item.id, nextWeek)
    expect(planRecord(db, 'a', nextWeek)!.days[0].meals[2].items).toHaveLength(0)
    expect(planRecord(db, 'a', WEEK)!.days[0].meals[2].items).toHaveLength(1)
    db = startEmptyWeek(db, 'a', shiftWeek(WEEK, 2))
    db = upsertItem(db, 'a', 1, planRecord(db, 'a', shiftWeek(WEEK, 2))!.days[1].meals[2].id, { id: 'x', foodId: 'riso', quantity: 10, unit: 'g' }, shiftWeek(WEEK, 2))
    expect(planRecord(db, 'a', shiftWeek(WEEK, 2))!.days[1].meals[2].items).toHaveLength(1)
    expect(db.plans.a.days[1].meals[2].items).toHaveLength(0)           // la settimana tipo non è stata toccata
  })
  it('impostazioni e piani settimanali: parseDb, merge commutativo e idempotente, la testa del piano non cancella le impostazioni', async () => {
    const x = setPlanEndDate(setPlanMode(copyIntoWeek(setPlanMode(base(), 'a', 'weekly'), 'a', 'template', WEEK), 'a', 'weekly'), 'a', '2027-01-31')
    expect(sameState(parseDb(JSON.parse(JSON.stringify(x))), x)).toBe(true)
    await new Promise((r) => setTimeout(r, 3))
    const y = put(base(), 'a', 4, 'latte', 100, 'ml')                       // un altro dispositivo modifica un giorno del piano ricorrente DOPO
    const ab = mergeDatabases(x, y), ba = mergeDatabases(y, x)
    expect(sameState(ab, ba)).toBe(true)
    expect(sameState(mergeDatabases(ab, ab), ab)).toBe(true)
    expect(planSettings(ab, 'a')).toEqual({ mode: 'weekly', endDate: '2027-01-31' })
    expect(planRecord(ab, 'a', WEEK)).not.toBeNull()
  })
})

describe('storico: cosa ho mangiato', () => {
  const day0 = addDays(WEEK, 0)
  it('legge i pasti completati con l\'istantanea: se poi il piano cambia, lo storico no', () => {
    let db = base()
    db = setMealDone(db, 'a', 0, mealId(db), true)
    db = removeItem(db, 'a', 0, db.plans.a.days[0].meals[2].items[0].id)   // il piano cambia dopo
    const h = historyBetween(db, { from: day0, to: day0 })
    expect(h).toHaveLength(1)
    expect(h[0]).toMatchObject({ date: day0, memberName: 'Anna', mealName: 'Pranzo', done: true, approx: false })
    expect(h[0].items).toEqual([{ foodId: 'riso', name: 'Riso basmati', category: 'Dispensa', quantity: 90, unit: 'g' }])
  })
  it('riaprendo il pasto esce dallo storico; i pasti non segnati compaiono solo se richiesti e solo fino a oggi', () => {
    let db = base()
    db = setMealDone(db, 'a', 0, mealId(db), true)
    db = setMealDone(db, 'a', 0, mealId(db), false)
    expect(historyBetween(db, { from: day0, to: day0 })).toEqual([])
    const all = historyBetween(db, { from: day0, to: addDays(day0, 6), includeUnticked: true })
    expect(all.every((m) => !m.done) && all.length > 0).toBe(true)
    expect(all.every((m) => m.date <= todayIso())).toBe(true)
    expect(all[0].items.length).toBeGreaterThan(0)
  })
  it('completamenti senza istantanea (versione precedente): ricostruiti dal piano e segnati approx', () => {
    let db = base()
    db = setMealDone(db, 'a', 0, mealId(db), true)
    const key = Object.keys(db.pantry.meals)[0]
    const { name: _n, items: _i, ...legacy } = db.pantry.meals[key]
    db = { ...db, pantry: { ...db.pantry, meals: { [key]: legacy } } }
    const h = historyBetween(db, { from: day0, to: day0 })
    expect(h[0].approx).toBe(true); expect(h[0].items.map((i) => i.name)).toEqual(['Riso basmati']); expect(h[0].mealName).toBe('Pranzo')
  })
  it('filtro per persona e totali per alimento (solo pasti completati, unità base)', () => {
    let db = put(put(base(), 'b', 0, 'riso', 0.1, 'kg'), 'a', 0, 'riso', 60, 'g')
    db = setMealDone(db, 'a', 0, mealId(db), true)
    db = setMealDone(db, 'b', 0, db.plans.b.days[0].meals[2].id, true)
    const all = historyBetween(db, { from: day0, to: day0 })
    expect(all.map((m) => m.memberName)).toEqual(['Anna', 'Bruno'])
    expect(historyBetween(db, { from: day0, to: day0, memberIds: ['b'] }).map((m) => m.memberName)).toEqual(['Bruno'])
    expect(foodTotals(all).find((f) => f.foodId === 'riso')).toMatchObject({ quantity: 250, unit: 'g', meals: 2 })   // 90 + 60 + 100
  })
  it('si possono segnare i giorni passati ma non quelli futuri', () => {
    const past = shiftWeek(WEEK, -2)
    const b0 = base()
    let db = setMealDone(b0, 'a', 0, mealId(b0), true, past)
    expect(Object.values(db.pantry.meals).some((m) => m.date === past)).toBe(true)
    const future = shiftWeek(WEEK, 2)
    db = setMealDone(db, 'a', 0, mealId(db), true, future)
    expect(Object.values(db.pantry.meals).some((m) => m.date === future)).toBe(false)
  })
  it('storico integratori e report Excel per soli pasti, soli integratori o entrambi', async () => {
    const { saveSupplement, setDoseTaken } = await import('./supplements')
    const { supplementHistoryBetween } = await import('./history')
    const { buildReport } = await import('./report')
    const b0 = base()
    let db = setMealDone(b0, 'a', 0, mealId(b0), true)
    const saved = saveSupplement(db, 'a', { name: 'Vitamina D', dose: '1 compressa', times: ['08:00'], days: [], remind: false })
    db = setDoseTaken(saved.db, saved.supplement, day0, '0', true, `${day0}T08:15:00.000Z`)

    const supps = supplementHistoryBetween(db, { from: day0, to: day0, memberIds: ['a'] })
    expect(supps).toHaveLength(1)
    expect(supps[0]).toMatchObject({ name: 'Vitamina D', dose: '1 compressa', taken: true, extra: false })

    const mealsOnly = buildReport(db, { from: day0, to: day0, scope: 'meals' })
    const suppsOnly = buildReport(db, { from: day0, to: day0, scope: 'supplements' })
    const both = buildReport(db, { from: day0, to: day0, scope: 'both' })
    expect(mealsOnly.rows).toBe(1)
    expect(suppsOnly.rows).toBe(1)
    expect(both.rows).toBe(2)
  })
})
