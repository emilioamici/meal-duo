/** Operazioni pure (immutabili) sul database: ogni mutazione aggiorna `updatedAt` dei record toccati. */
import type {
  AppDatabase, PantryState, DayIndex, DayPlan, ExtraItem, FoodCatalogItem, FoodCategory, Meal, MealItem, MealTemplate, Member, ShoppingCheck, ShoppingFilters, WeeklyPlan,
} from '../types'
import { DAY_INDEXES } from '../types'
import { nowIso, uid } from '../lib/ids'
import { capitalize, findCanonical, findExact, guessCategory, normalizeName } from '../lib/foodMatch'
import { cleanUnit, round2 } from '../lib/units'
import { getActor } from '../lib/actor'
import { mealKey, pantryStock, planConsumption, stockKey } from './pantry'
import { allPlansOf, dayPlan, hasOverride, planRecord, planSettings, weekPlanKey } from './planning'
import { currentWeekStart, dateOfDay, isIso, todayIso } from '../lib/weeks'
import { buildShoppingList, checkKey, purchaseKeyOf } from './shoppingListEngine'
import { withVariant, withoutVariant } from './variants'

export const DEFAULT_MEALS = ['Colazione', 'Spuntino mattina', 'Pranzo', 'Merenda', 'Cena']
export const MEMBER_COLORS = ['#c9692a', '#2a8f78', '#c0506a', '#e0a93e', '#8a5fa8', '#3f87b8', '#6aa84f', '#5b6577']

/** Data dei record segnaposto (demo, copia locale vuota): antica di proposito, così nel merge vince sempre il contenuto di Drive. */
export const EPOCH = '2000-01-01T00:00:00.000Z'
/** Valore usato fino alla versione precedente: i dati già salvati sui dispositivi lo hanno ancora. */
const LEGACY_EPOCH = '2026-01-01T00:00:00.000Z'

export function emptyDay(at: string = nowIso(), meals: string[] = DEFAULT_MEALS): DayPlan {
  return { updatedAt: at, meals: meals.map((name) => ({ id: uid('meal'), name, items: [] })) }
}

export function emptyPlan(memberId: string, at: string = nowIso()): WeeklyPlan {
  return { memberId, updatedAt: at, days: DAY_INDEXES.map(() => emptyDay(at)) }
}

export const emptyPantry = (): PantryState => ({ purchases: {}, adjustments: {}, meals: {} })

/** Famiglia vuota con un solo membro (chi la crea). */
export function emptyDb(houseName = 'La nostra famiglia', memberName = 'Io', email?: string): AppDatabase {
  const at = nowIso()
  const member: Member = { id: uid('mem'), name: memberName, color: MEMBER_COLORS[0], email: email || undefined, updatedAt: at }
  return {
    schema: 'meal-duo-db',
    version: 1,
    houseName,
    members: [member],
    foodCatalog: [],
    plans: { [member.id]: emptyPlan(member.id, at) },
    shopping: { checks: {}, extras: [], resetAt: EPOCH },
    planSettings: {},
    weekPlans: {},
    pantry: emptyPantry(),
    supplements: {},
    supplementLogs: {},
    lastUpdated: at,
  }
}

const touch = (db: AppDatabase, at: string): AppDatabase => ({ ...db, lastUpdated: at })

/** Il database è ancora quello di esempio / mai modificato (lastUpdated resta all'epoca). */
export const isPristine = (db: AppDatabase): boolean => db.lastUpdated === EPOCH || db.lastUpdated === LEGACY_EPOCH

export const liveMembers = (db: AppDatabase): Member[] => db.members.filter((m) => !m.deleted)
export const liveFoods = (db: AppDatabase): FoodCatalogItem[] => db.foodCatalog.filter((f) => !f.deleted)
export const foodById = (db: AppDatabase, id: string): FoodCatalogItem | undefined => db.foodCatalog.find((f) => f.id === id)

/* ---------------- Alimenti / catalogo ---------------- */

/** Restituisce l'alimento canonico per `name`, creandolo se non esiste (match sicuro, vedi findCanonical). */
export function ensureFood(
  db: AppDatabase,
  name: string,
  unit: string,
  category?: FoodCategory,
  /** `exact`: abbina solo un nome identico (inserimento a mano); altrimenti anche plurali, ordine delle parole, typo e nomi contenuti (import) */
  opts: { exact?: boolean } = {},
): { db: AppDatabase; food: FoodCatalogItem; created: boolean } {
  const existing = opts.exact ? findExact(db.foodCatalog, name) : findCanonical(db.foodCatalog, name)
  if (existing) return { db, food: existing, created: false }
  const at = nowIso()
  const food: FoodCatalogItem = {
    id: uid('food'),
    name: capitalize(name),
    unit: cleanUnit(unit),
    category: category ?? guessCategory(name),
    updatedAt: at,
  }
  return { db: touch({ ...db, foodCatalog: [...db.foodCatalog, food] }, at), food, created: true }
}

export function updateFood(db: AppDatabase, id: string, patch: Partial<Pick<FoodCatalogItem, 'name' | 'unit' | 'category' | 'aliases' | 'variants' | 'minStock'>>): AppDatabase {
  const at = nowIso()
  return touch({ ...db, foodCatalog: db.foodCatalog.map((f) => (f.id === id ? { ...f, ...patch, updatedAt: at } : f)) }, at)
}

export function foodUsage(db: AppDatabase, foodId: string): number {
  let n = 0
  for (const plan of [...Object.values(db.plans), ...Object.values(db.weekPlans ?? {})]) {
    if (plan.deleted) continue
    for (const day of plan.days) for (const meal of day.meals) for (const it of meal.items) if (it.foodId === foodId) n++
  }
  return n
}

export function deleteFood(db: AppDatabase, id: string): AppDatabase {
  if (foodUsage(db, id) > 0) return db
  const at = nowIso()
  const foodCatalog = db.foodCatalog.map((f) => {
    if (f.id === id) return { ...f, deleted: true, updatedAt: at }
    if (!f.variants?.some((v) => v.foodId === id)) return f
    const rest = f.variants.filter((v) => v.foodId !== id)
    return { ...f, variants: rest.length ? rest : undefined, updatedAt: at }
  })
  return touch({ ...db, foodCatalog }, at)
}

/** «Sono diversi»: si tengono entrambi e la coppia non viene più proposta come duplicato. */
export function keepBoth(db: AppDatabase, aId: string, bId: string): AppDatabase {
  if (aId === bId) return db
  const at = nowIso()
  return touch({ ...db, foodCatalog: db.foodCatalog.map((f) => (f.id === aId ? { ...f, distinct: [...new Set([...(f.distinct ?? []), bId])], updatedAt: at } : f)) }, at)
}

/* ---------------- Varianti ---------------- */

export function setVariant(db: AppDatabase, aId: string, bId: string, amount: number, variantAmount: number): AppDatabase {
  const at = nowIso()
  return touch({ ...db, foodCatalog: withVariant(db.foodCatalog, aId, bId, amount, variantAmount, at) }, at)
}

export function removeVariant(db: AppDatabase, aId: string, bId: string): AppDatabase {
  const at = nowIso()
  return touch({ ...db, foodCatalog: withoutVariant(db.foodCatalog, aId, bId, at) }, at)
}

/** Unisce `removeId` dentro `keepId`: tutte le voci dei piani puntano a `keepId`; il vecchio nome diventa alias. */
export function mergeFoods(db: AppDatabase, keepId: string, removeId: string): AppDatabase {
  if (keepId === removeId) return db
  const keep = foodById(db, keepId)
  const gone = foodById(db, removeId)
  if (!keep || !gone) return db
  const at = nowIso()
  const remapPlan = (plan: WeeklyPlan): WeeklyPlan => {
    let planTouched = false
    const days = plan.days.map((day) => {
      let touched = false
      const meals = day.meals.map((meal) => {
        if (!meal.items.some((i) => i.foodId === removeId)) return meal
        touched = true
        return { ...meal, items: meal.items.map((i) => (i.foodId === removeId ? { ...i, foodId: keepId } : i)) }
      })
      if (!touched) return day
      planTouched = true
      return { ...day, meals, updatedAt: at }
    })
    return planTouched ? { ...plan, days, updatedAt: at } : plan
  }
  const plans: Record<string, WeeklyPlan> = Object.fromEntries(Object.entries(db.plans).map(([k, p]) => [k, remapPlan(p)]))
  const weekPlans: Record<string, WeeklyPlan> = Object.fromEntries(Object.entries(db.weekPlans ?? {}).map(([k, p]) => [k, remapPlan(p)]))
  const aliases = [...new Set([...(keep.aliases ?? []), gone.name, ...(gone.aliases ?? [])])].filter((a) => normalizeName(a) !== normalizeName(keep.name))
  const remap = <T extends { foodId: string }>(x: T): T => (x.foodId === removeId ? { ...x, foodId: keepId } : x)
  const mapRecords = <T extends { foodId: string; updatedAt: string }>(r: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.foodId === removeId ? { ...v, foodId: keepId, updatedAt: at } : v]))
  const retarget = (f: FoodCatalogItem): FoodCatalogItem => {
    const inherits = f.id === keepId && !!gone.variants?.length
    if (!inherits && !f.variants?.some((v) => v.foodId === removeId)) return f
    const list = [...(f.variants ?? []), ...(inherits ? gone.variants! : [])].map(remap).filter((v, i, a) => v.foodId !== f.id && a.findIndex((w) => w.foodId === v.foodId) === i)
    return { ...f, variants: list.length ? list : undefined, updatedAt: at }
  }
  return touch({
    ...db,
    plans,
    weekPlans,
    pantry: {
      purchases: mapRecords(db.pantry.purchases),
      adjustments: mapRecords(db.pantry.adjustments),
      meals: Object.fromEntries(Object.entries(db.pantry.meals).map(([k, m]) => [k, m.consumed.some((c) => c.foodId === removeId) || m.items?.some((c) => c.foodId === removeId) ? { ...m, consumed: m.consumed.map(remap), items: m.items?.map(remap), updatedAt: at } : m])),
    },
    foodCatalog: db.foodCatalog.map((f) => {
      if (f.id === keepId) return { ...retarget(f), aliases, updatedAt: at }
      if (f.id === removeId) return { ...f, deleted: true, updatedAt: at }
      return retarget(f)
    }),
  }, at)
}

/* ---------------- Membri ---------------- */

export function addMember(db: AppDatabase, name: string, color: string, email?: string): { db: AppDatabase; member: Member } {
  const at = nowIso()
  const member: Member = { id: uid('mem'), name: name.trim(), color, email: email?.trim() || undefined, updatedAt: at }
  return {
    member,
    db: touch({ ...db, members: [...db.members, member], plans: { ...db.plans, [member.id]: emptyPlan(member.id, at) } }, at),
  }
}

export function updateMember(db: AppDatabase, id: string, patch: Partial<Pick<Member, 'name' | 'color' | 'email' | 'joinedAt'>>): AppDatabase {
  const at = nowIso()
  return touch({ ...db, members: db.members.map((m) => (m.id === id ? { ...m, ...patch, updatedAt: at } : m)) }, at)
}

export function removeMember(db: AppDatabase, id: string): AppDatabase {
  if (liveMembers(db).length <= 1) return db
  const at = nowIso()
  const plan = db.plans[id]
  const weekPlans = Object.fromEntries(Object.entries(db.weekPlans ?? {}).map(([k, p]) => [k, k.startsWith(`${id}|`) ? { ...p, deleted: true, updatedAt: at } : p]))
  return touch({
    ...db,
    members: db.members.map((m) => (m.id === id ? { ...m, deleted: true, updatedAt: at } : m)),
    plans: plan ? { ...db.plans, [id]: { ...plan, deleted: true, updatedAt: at } } : db.plans,
    weekPlans,
  }, at)
}

/* ---------------- Piano: giorni e pasti ---------------- */

/**
 * Il posto dove sta il piano che si sta modificando: la settimana tipo (piano ricorrente) o il piano della singola settimana
 * (modalità «una settimana alla volta», creato vuoto se non c'è ancora; oppure l'eccezione al piano ricorrente, se quella settimana ce l'ha). `weekStart` è il lunedì della settimana guardata.
 */
function writePlan(db: AppDatabase, memberId: string, weekStart: string, fn: (p: WeeklyPlan, at: string) => WeeklyPlan): AppDatabase {
  const at = nowIso()
  if (planSettings(db, memberId).mode === 'weekly' || hasOverride(db, memberId, weekStart)) {
    const key = weekPlanKey(memberId, weekStart)
    const cur = db.weekPlans?.[key]
    const base = cur && !cur.deleted ? cur : emptyPlan(memberId, at)
    return touch({ ...db, weekPlans: { ...(db.weekPlans ?? {}), [key]: fn(base, at) } }, at)
  }
  const plan = db.plans[memberId] ?? emptyPlan(memberId, at)
  return touch({ ...db, plans: { ...db.plans, [memberId]: fn(plan, at) } }, at)
}

function mapDay(db: AppDatabase, memberId: string, day: DayIndex, fn: (d: DayPlan) => DayPlan, weekStart: string = currentWeekStart()): AppDatabase {
  return writePlan(db, memberId, weekStart, (plan, at) => {
    const days = plan.days.map((d, i) => (i === day ? { ...fn(d), updatedAt: at, by: getActor() } : d))
    return { ...plan, deleted: undefined, days, updatedAt: at, by: getActor() }
  })
}

export function addMeal(db: AppDatabase, memberId: string, day: DayIndex, name: string, weekStart?: string): AppDatabase {
  return mapDay(db, memberId, day, (d) => ({ ...d, meals: [...d.meals, { id: uid('meal'), name: name.trim() || 'Pasto', items: [] }] }), weekStart)
}

export function renameMeal(db: AppDatabase, memberId: string, day: DayIndex, mealId: string, name: string, weekStart?: string): AppDatabase {
  return mapDay(db, memberId, day, (d) => ({ ...d, meals: d.meals.map((m) => (m.id === mealId ? { ...m, name: name.trim() || m.name } : m)) }), weekStart)
}

export function removeMeal(db: AppDatabase, memberId: string, day: DayIndex, mealId: string, weekStart?: string): AppDatabase {
  return mapDay(db, memberId, day, (d) => ({ ...d, meals: d.meals.filter((m) => m.id !== mealId) }), weekStart)
}

/** Inserisce o sostituisce una voce; `moveToMealId` permette di spostarla in un altro pasto. */
export function upsertItem(db: AppDatabase, memberId: string, day: DayIndex, mealId: string, item: MealItem, weekStart?: string): AppDatabase {
  return mapDay(db, memberId, day, (d) => {
    const without = d.meals.map((m) => ({ ...m, items: m.items.filter((i) => i.id !== item.id) }))
    return { ...d, meals: without.map((m) => (m.id === mealId ? { ...m, items: [...m.items, item] } : m)) }
  }, weekStart)
}

export function removeItem(db: AppDatabase, memberId: string, day: DayIndex, itemId: string, weekStart?: string): AppDatabase {
  return mapDay(db, memberId, day, (d) => ({ ...d, meals: d.meals.map((m) => ({ ...m, items: m.items.filter((i) => i.id !== itemId) })) }), weekStart)
}

const cloneMeals = (meals: Meal[]): Meal[] =>
  meals.map((m) => ({ id: uid('meal'), name: m.name, items: m.items.map((i) => ({ ...i, id: uid('it') })) }))

export function copyDay(
  db: AppDatabase,
  memberId: string,
  from: DayIndex,
  to: DayIndex[],
  weekStart: string = currentWeekStart(),
  toMemberId: string = memberId,
): AppDatabase {
  const src = planRecord(db, memberId, weekStart)?.days[from]
  if (!src) return db
  let next = db
  for (const t of to) {
    if (toMemberId === memberId && t === from) continue
    next = mapDay(next, toMemberId, t, (d) => ({ ...d, meals: cloneMeals(src.meals) }), weekStart)
  }
  return next
}

/** Copia un singolo pasto su altri giorni (e/o su un altro membro). Se esiste già un pasto con lo stesso nome, ne sostituisce gli alimenti. */
export function copyMeal(
  db: AppDatabase,
  memberId: string,
  from: DayIndex,
  mealId: string,
  to: DayIndex[],
  weekStart: string = currentWeekStart(),
  toMemberId: string = memberId,
): AppDatabase {
  const src = planRecord(db, memberId, weekStart)?.days[from]?.meals.find((m) => m.id === mealId)
  if (!src) return db
  const targetName = normalizeName(src.name)
  let next = db
  for (const t of to) {
    if (toMemberId === memberId && t === from) continue
    next = mapDay(next, toMemberId, t, (d) => {
      const clonedItems = src.items.map((i) => ({ ...i, id: uid('it') }))
      const idx = d.meals.findIndex((m) => normalizeName(m.name) === targetName)
      if (idx >= 0) {
        return { ...d, meals: d.meals.map((m, i) => (i === idx ? { ...m, items: clonedItems } : m)) }
      }
      return { ...d, meals: [...d.meals, { id: uid('meal'), name: src.name, items: clonedItems }] }
    }, weekStart)
  }
  return next
}

/* ---------------- Pasti salvati (template) ---------------- */

export function liveMealTemplates(db: AppDatabase): MealTemplate[] {
  return Object.values(db.mealTemplates ?? {})
    .filter((t) => !t.deleted)
    .sort((a, b) => a.name.localeCompare(b.name, 'it'))
}

export function saveMealTemplate(db: AppDatabase, name: string, items: MealItem[], existingId?: string): AppDatabase {
  const cleanName = name.trim()
  if (!cleanName || items.length === 0) return db
  const at = nowIso()
  const id = existingId ?? uid('tpl')
  const tpl: MealTemplate = {
    id,
    name: cleanName,
    items: items.map((i) => ({ ...i, id: uid('it') })),
    by: getActor(),
    updatedAt: at,
  }
  return touch({ ...db, mealTemplates: { ...(db.mealTemplates ?? {}), [id]: tpl } }, at)
}

export function deleteMealTemplate(db: AppDatabase, id: string): AppDatabase {
  const cur = db.mealTemplates?.[id]
  if (!cur || cur.deleted) return db
  const at = nowIso()
  return touch({ ...db, mealTemplates: { ...(db.mealTemplates ?? {}), [id]: { ...cur, deleted: true, by: getActor(), updatedAt: at } } }, at)
}

export function addMealFromTemplate(
  db: AppDatabase,
  memberId: string,
  day: DayIndex,
  templateId: string,
  scale = 1,
  weekStart?: string,
  customName?: string,
): AppDatabase {
  const tpl = db.mealTemplates?.[templateId]
  if (!tpl || tpl.deleted) return db
  const k = scale > 0 && Number.isFinite(scale) ? scale : 1
  const items = tpl.items.map((i) => ({ ...i, id: uid('it'), quantity: round2(i.quantity * k) }))
  return mapDay(db, memberId, day, (d) => ({ ...d, meals: [...d.meals, { id: uid('meal'), name: (customName ?? tpl.name).trim() || tpl.name, items }] }), weekStart)
}

export function applyMealTemplate(
  db: AppDatabase,
  memberId: string,
  day: DayIndex,
  mealId: string,
  templateId: string,
  scale = 1,
  weekStart?: string,
): AppDatabase {
  const tpl = db.mealTemplates?.[templateId]
  if (!tpl || tpl.deleted) return db
  const k = scale > 0 && Number.isFinite(scale) ? scale : 1
  const items = tpl.items.map((i) => ({ ...i, id: uid('it'), quantity: round2(i.quantity * k) }))
  return mapDay(db, memberId, day, (d) => ({ ...d, meals: d.meals.map((m) => (m.id === mealId ? { ...m, items: [...m.items, ...items] } : m)) }), weekStart)
}

export function clearDay(db: AppDatabase, memberId: string, day: DayIndex, weekStart?: string): AppDatabase {
  return mapDay(db, memberId, day, (d) => ({ ...d, meals: d.meals.map((m) => ({ ...m, items: [] })) }), weekStart)
}

/** Svuota tutti gli alimenti dai pasti della settimana di `memberId` (e, con `includeFuture`, anche da tutte le settimane successive). */
export function clearWeekPlan(db: AppDatabase, memberId: string, weekStart: string = currentWeekStart(), includeFuture = false): AppDatabase {
  const at = nowIso()
  const by = getActor()
  const clearDays = (p: WeeklyPlan): WeeklyPlan => ({
    ...p,
    days: p.days.map((d) => ({ ...d, meals: d.meals.map((m) => ({ ...m, items: [] })), updatedAt: at, by })),
    updatedAt: at,
    by,
  })
  let next = db
  const recurring = planSettings(db, memberId).mode === 'recurring'
  const override = hasOverride(db, memberId, weekStart)
  if (!recurring || override) {
    const key = weekPlanKey(memberId, weekStart)
    const cur = db.weekPlans?.[key]
    if (cur && !cur.deleted) {
      next = touch({ ...next, weekPlans: { ...(next.weekPlans ?? {}), [key]: clearDays(cur) } }, at)
    }
  }
  // il piano ricorrente si svuota se è quello della settimana guardata, o se si svuotano anche le settimane successive
  if (recurring && (!override || includeFuture)) {
    const cur = db.plans[memberId]
    if (cur && !cur.deleted) {
      next = touch({ ...next, plans: { ...next.plans, [memberId]: clearDays(cur) } }, at)
    }
  }
  if (includeFuture) {
    const prefix = `${memberId}|`
    let weekPlansChanged = false
    const weekPlans = { ...(next.weekPlans ?? {}) }
    for (const [k, p] of Object.entries(weekPlans)) {
      if (!k.startsWith(prefix) || p.deleted) continue
      const wDate = k.slice(prefix.length)
      if (wDate >= weekStart) {
        weekPlans[k] = clearDays(p)
        weekPlansChanged = true
      }
    }
    if (weekPlansChanged) next = touch({ ...next, weekPlans }, at)
  }
  return next
}

/** Sostituisce l'intera settimana tipo, cioè il piano ricorrente (usato dall'import JSON). */
export function replaceRecurringPlan(db: AppDatabase, memberId: string, days: DayPlan[]): AppDatabase {
  const at = nowIso(), by = getActor()
  const stamped = DAY_INDEXES.map((i) => ({ ...(days[i] ?? emptyDay(at, [])), updatedAt: at, by }))
  return touch({ ...db, plans: { ...db.plans, [memberId]: { memberId, updatedAt: at, by, days: stamped } } }, at)
}

/**
 * Sostituisce solo i giorni indicati di una precisa settimana (usato dall'import JSON): gli altri giorni restano quelli che valevano
 * e le altre settimane non si toccano. Con il piano ricorrente la settimana diventa un'eccezione (`override`), copiata dalla settimana tipo.
 */
export function replaceWeekDays(db: AppDatabase, memberId: string, weekStart: string, days: Partial<Record<DayIndex, DayPlan>>): AppDatabase {
  const at = nowIso(), by = getActor()
  const key = weekPlanKey(memberId, weekStart)
  const own = planSettings(db, memberId).mode === 'weekly' || hasOverride(db, memberId, weekStart)
  const cur = own ? planRecord(db, memberId, weekStart) : null
  const next = DAY_INDEXES.map((i): DayPlan => {
    const d = days[i]
    if (d) return { ...d, updatedAt: at, by }
    if (cur) return cur.days[i]
    // gli id dei pasti restano gli stessi: i pasti già completati in questa settimana restano completati. La data è quella di adesso
    // perché nel merge non riemerga un vecchio piano di questa settimana.
    const src = own ? undefined : dayPlan(db, memberId, weekStart, i)
    return src ? { ...src, updatedAt: at } : emptyDay(at)
  })
  const override = planSettings(db, memberId).mode === 'recurring' || cur?.override ? true : undefined
  return touch({ ...db, weekPlans: { ...(db.weekPlans ?? {}), [key]: { memberId, updatedAt: at, by, days: next, override } } }, at)
}

/** Toglie il piano proprio di quella settimana: torna a valere il piano ricorrente. */
export function removeOverride(db: AppDatabase, memberId: string, weekStart: string): AppDatabase {
  if (!hasOverride(db, memberId, weekStart)) return db
  const at = nowIso()
  const key = weekPlanKey(memberId, weekStart)
  return touch({ ...db, weekPlans: { ...db.weekPlans, [key]: { ...db.weekPlans[key], deleted: true, by: getActor(), updatedAt: at } } }, at)
}

/* ---------------- Ricorrenza del piano ---------------- */

const putSettings = (db: AppDatabase, memberId: string, patch: { mode?: 'recurring' | 'weekly'; endDate?: string | null }): AppDatabase => {
  const at = nowIso()
  const cur = planSettings(db, memberId)
  const endDate = patch.endDate === undefined ? cur.endDate : patch.endDate === null ? undefined : patch.endDate
  const rec = { memberId, mode: patch.mode ?? cur.mode, endDate: isIso(endDate) ? endDate : undefined, by: getActor(), updatedAt: at }
  return touch({ ...db, planSettings: { ...(db.planSettings ?? {}), [memberId]: rec } }, at)
}

/**
 * Passa dal piano ricorrente a quello settimana per settimana e viceversa. Non cancella nulla: la settimana tipo e i piani
 * delle singole settimane restano dove sono, e si possono copiare l'uno nell'altro.
 */
export const setPlanMode = (db: AppDatabase, memberId: string, mode: 'recurring' | 'weekly'): AppDatabase => (planSettings(db, memberId).mode === mode ? db : putSettings(db, memberId, { mode }))

/** Ultimo giorno (compreso) in cui il piano ricorrente vale; `null` = nessuna fine. */
export const setPlanEndDate = (db: AppDatabase, memberId: string, endDate: string | null): AppDatabase => putSettings(db, memberId, { endDate })

/**
 * Riempie la settimana `to` (modalità «una settimana alla volta») copiando la settimana tipo (`from = 'template'`) o un'altra settimana.
 * I pasti ricevono id nuovi: il piano copiato è indipendente dall'originale.
 */
export function copyIntoWeek(db: AppDatabase, memberId: string, from: 'template' | string, to: string): AppDatabase {
  const src = from === 'template' ? db.plans[memberId] : db.weekPlans?.[weekPlanKey(memberId, from)]
  if (!src || src.deleted) return db
  const at = nowIso(), by = getActor()
  const days = DAY_INDEXES.map((i) => ({ meals: cloneMeals(src.days[i]?.meals ?? []), updatedAt: at, by }))
  return touch({ ...db, weekPlans: { ...(db.weekPlans ?? {}), [weekPlanKey(memberId, to)]: { memberId, updatedAt: at, by, days } } }, at)
}

/** Crea la settimana vuota (con i pasti di base) in modalità «una settimana alla volta». */
export function startEmptyWeek(db: AppDatabase, memberId: string, weekStart: string): AppDatabase {
  const at = nowIso()
  return touch({ ...db, weekPlans: { ...(db.weekPlans ?? {}), [weekPlanKey(memberId, weekStart)]: emptyPlan(memberId, at) } }, at)
}

/* ---------------- Spesa ---------------- */

export function toggleCheck(db: AppDatabase, key: string, checked: boolean, by?: string): AppDatabase {
  const at = nowIso()
  return touch({ ...db, shopping: { ...db.shopping, checks: { ...db.shopping.checks, [key]: { key, checked, by: by ?? getActor(), updatedAt: at } } } }, at)
}

type LineRef = { key: string; foodId: string; unit: string; toBuy?: number }

const putCheck = (db: AppDatabase, lineKey: string, weekStart: string, value: Pick<ShoppingCheck, 'checked' | 'hidden' | 'gap' | 'purchase'>): AppDatabase => {
  const at = nowIso(), key = checkKey(lineKey, weekStart)
  return touch({ ...db, shopping: { ...db.shopping, checks: { ...db.shopping.checks, [key]: { key, ...value, by: getActor(), updatedAt: at } } } }, at)
}

const putPurchase = (db: AppDatabase, key: string, line: LineRef, quantity: number): AppDatabase => {
  const at = nowIso()
  return touch({ ...db, pantry: { ...db.pantry, purchases: { ...db.pantry.purchases, [key]: { key, foodId: line.foodId, unit: line.unit, quantity, by: getActor(), updatedAt: at } } } }, at)
}

const dropPurchase = (db: AppDatabase, key: string | undefined): AppDatabase => {
  const p = key ? db.pantry.purchases[key] : undefined
  if (!p || p.deleted) return db
  const at = nowIso()
  return touch({ ...db, pantry: { ...db.pantry, purchases: { ...db.pantry.purchases, [p.key]: { ...p, deleted: true, by: getActor(), updatedAt: at } } } }, at)
}

/** Chiave libera per un nuovo acquisto: se la riga era già stata presa in questa spesa, il nuovo si somma. Due dispositivi che spuntano la stessa riga scelgono la stessa. */
const freePurchaseKey = (db: AppDatabase, lineKey: string): string => {
  const base = `${lineKey}|${db.shopping.resetAt}`
  const live = (k: string) => !!db.pantry.purchases[k] && !db.pantry.purchases[k].deleted
  let key = base
  for (let n = 2; live(key); n++) key = `${base}|${n}`
  return key
}

const missingNow = (db: AppDatabase, lineKey: string, weekStart: string, filters?: ShoppingFilters): number =>
  buildShoppingList(db, filters, true, weekStart).find((l) => l.key === lineKey)?.toBuy ?? 0

/**
 * Spunta una riga della spesa: con `quantity` (unità base della riga) il preso entra anche in dispensa, e se non basta la riga resta
 * da comprare per ciò che manca. Senza quantità la riga conta come presa così com'è.
 */
export function checkLine(db: AppDatabase, line: LineRef, quantity: number | null, weekStart: string = currentWeekStart()): AppDatabase {
  if (quantity === null || !(quantity > 0)) return putCheck(db, line.key, weekStart, { checked: true, gap: line.toBuy })
  const purchase = freePurchaseKey(db, line.key)
  return putPurchase(putCheck(db, line.key, weekStart, { checked: true, purchase }), purchase, line, quantity)
}

/** Elimina una riga dalla lista (swipe): sparisce per questa spesa e, se era spuntata, l'acquisto esce dalla dispensa. Torna se poi ne manca di più. */
export function hideLine(db: AppDatabase, lineKey: string, weekStart: string = currentWeekStart(), filters?: ShoppingFilters): AppDatabase {
  const checked = buildShoppingList(db, filters, true, weekStart).find((l) => l.key === lineKey)?.checked
  const next = checked ? uncheckLine(db, lineKey, weekStart) : db
  return putCheck(next, lineKey, weekStart, { checked: false, hidden: true, gap: missingNow(next, lineKey, weekStart, filters) })
}

/** Riporta in lista le righe eliminate. */
export function restoreLines(db: AppDatabase, lineKeys: string[], weekStart: string = currentWeekStart()): AppDatabase {
  return lineKeys.reduce((d, k) => putCheck(d, k, weekStart, { checked: false }), db)
}

/** Cambia la quantità presa di una riga già spuntata (la dispensa si aggiorna di conseguenza). */
export function setPurchaseQuantity(db: AppDatabase, line: LineRef, quantity: number, weekStart: string = currentWeekStart(), filters?: ShoppingFilters): AppDatabase {
  const key = purchaseKeyOf(db, line.key, weekStart)
  const cur = key ? db.pantry.purchases[key] : undefined
  if (!(quantity > 0)) {
    if (!cur || cur.deleted) return db
    const next = dropPurchase(db, key)
    return putCheck(next, line.key, weekStart, { checked: true, purchase: key, gap: missingNow(next, line.key, weekStart, filters) })
  }
  if (cur && !cur.deleted && cur.quantity === quantity) return db
  const purchase = key ?? freePurchaseKey(db, line.key)
  return putPurchase(putCheck(db, line.key, weekStart, { checked: true, purchase }), purchase, line, quantity)
}

/** Toglie la spunta: l'acquisto corrispondente esce dalla dispensa. */
export function uncheckLine(db: AppDatabase, lineKey: string, weekStart: string = currentWeekStart()): AppDatabase {
  return putCheck(dropPurchase(db, purchaseKeyOf(db, lineKey, weekStart)), lineKey, weekStart, { checked: false })
}

/** Porta la giacenza di `foodId` (unità base `unit`) a `target` con una correzione manuale. */
export function setPantryQuantity(db: AppDatabase, foodId: string, unit: string, target: number): AppDatabase {
  const at = nowIso()
  const current = pantryStock(db).get(stockKey(foodId, unit)) ?? 0
  const delta = Math.max(0, target) - current
  if (Math.abs(delta) < 1e-9) return db
  const id = uid('adj')
  return touch({ ...db, pantry: { ...db.pantry, adjustments: { ...db.pantry.adjustments, [id]: { id, foodId, unit, quantity: delta, by: getActor(), updatedAt: at } } } }, at)
}

/**
 * «Svuota dispensa»: porta a zero tutto ciò che c'è in casa. Gli acquisti della spesa in corso si annullano (così togliere dopo la
 * spunta in lista non li sottrae due volte), il resto si azzera con una correzione; i pasti completati non si toccano (servono allo storico).
 * L'id della correzione dipende dallo stato di partenza: se due dispositivi svuotano la stessa dispensa, nel merge conta una volta sola.
 */
export function emptyPantryStock(db: AppDatabase): AppDatabase {
  const full = [...pantryStock(db)].filter(([, q]) => q > 1e-9).map(([k]) => k)
  if (!full.length) return db
  const at = nowIso(), by = getActor()
  const keys = new Set(full)
  const purchases = Object.fromEntries(Object.entries(db.pantry.purchases).map(([k, p]) =>
    [k, !p.deleted && k.includes(`|${db.shopping.resetAt}`) && keys.has(stockKey(p.foodId, p.unit)) ? { ...p, deleted: true, by, updatedAt: at } : p]))
  const next = { ...db, pantry: { ...db.pantry, purchases } }
  const rest = pantryStock(next)
  const adjustments = { ...db.pantry.adjustments }
  for (const k of full) {
    const q = rest.get(k) ?? 0
    if (Math.abs(q) < 1e-9) continue
    const [foodId, unit] = k.split('|')
    const id = `empty|${k}|${db.lastUpdated}`
    adjustments[id] = { id, foodId, unit, quantity: -q, by, updatedAt: at }
  }
  return touch({ ...next, pantry: { ...next.pantry, adjustments } }, at)
}

/**
 * Completa (o riapre) un pasto di quella data: completandolo si scalano dalla dispensa gli alimenti, riaprendolo si rimettono.
 * Si possono segnare anche i giorni passati (è così che si recupera lo storico), mai quelli futuri. Al completamento si
 * conservano nome e alimenti previsti: lo storico non dipende da come sarà il piano in futuro.
 */
export function setMealDone(db: AppDatabase, memberId: string, day: DayIndex, mealId: string, done: boolean, weekStart: string = currentWeekStart()): AppDatabase {
  const meal = dayPlan(db, memberId, weekStart, day)?.meals.find((m) => m.id === mealId)
  if (!meal) return db
  const date = dateOfDay(weekStart, day)
  if (date > todayIso()) return db
  const at = nowIso()
  const key = mealKey(memberId, date, mealId)
  if (!!db.pantry.meals[key]?.done === done) return db
  const { consumed, missing } = done ? planConsumption(db, meal.items) : { consumed: [], missing: 0 }
  const snapshot = done ? { name: meal.name, items: meal.items.filter((i) => i.quantity > 0).map((i) => ({ foodId: i.foodId, quantity: i.quantity, unit: i.unit })) } : { name: db.pantry.meals[key]?.name ?? meal.name, items: db.pantry.meals[key]?.items }
  const log = { key, memberId, date, mealId, done, consumed, missing: missing || undefined, ...snapshot, by: getActor(), updatedAt: at }
  return touch({ ...db, pantry: { ...db.pantry, meals: { ...db.pantry.meals, [key]: log } } }, at)
}

export function addExtra(db: AppDatabase, name: string, quantity?: string): AppDatabase {
  const at = nowIso()
  const extra: ExtraItem = { id: uid('x'), name: capitalize(name), quantity: quantity?.trim() || undefined, checked: false, updatedAt: at, by: getActor() }
  return touch({ ...db, shopping: { ...db.shopping, extras: [...db.shopping.extras, extra] } }, at)
}

export function addExtras(db: AppDatabase, items: { name: string; quantity?: string }[]): AppDatabase {
  const valid = items.map((x) => ({ name: x.name.trim(), quantity: x.quantity?.trim() || undefined })).filter((x) => x.name.length > 0)
  if (valid.length === 0) return db
  const at = nowIso()
  const actor = getActor()
  const added: ExtraItem[] = valid.map((x) => ({ id: uid('x'), name: capitalize(x.name), quantity: x.quantity, checked: false, updatedAt: at, by: actor }))
  return touch({ ...db, shopping: { ...db.shopping, extras: [...db.shopping.extras, ...added] } }, at)
}

export function toggleExtra(db: AppDatabase, id: string, checked: boolean): AppDatabase {
  const at = nowIso()
  return touch({ ...db, shopping: { ...db.shopping, extras: db.shopping.extras.map((e) => (e.id === id ? { ...e, checked, updatedAt: at, by: getActor() } : e)) } }, at)
}

export function removeExtra(db: AppDatabase, id: string): AppDatabase {
  const at = nowIso()
  return touch({ ...db, shopping: { ...db.shopping, extras: db.shopping.extras.map((e) => (e.id === id ? { ...e, deleted: true, updatedAt: at } : e)) } }, at)
}

/** "Nuova spesa": azzera le spunte (resetAt) ed elimina gli extra già acquistati. */
export function resetShopping(db: AppDatabase): AppDatabase {
  const at = nowIso()
  return touch({
    ...db,
    shopping: {
      checks: {},
      resetAt: at,
      extras: db.shopping.extras.map((e) => (!e.deleted && e.checked ? { ...e, deleted: true, updatedAt: at } : e)),
    },
  }, at)
}

/**
 * «Svuota lista»: toglie dalla lista tutte le righe di quella settimana (si riportano con «Ripristina», e tornano da sole se piano o
 * dispensa cambiano e ne manca di più) e tutti gli extra. Chiude anche la spesa in corso, come «Nuova spesa»: ciò che è già stato
 * preso resta in dispensa. Le righe già eliminate in altre settimane restano eliminate.
 */
export function emptyShoppingList(db: AppDatabase, weekStart: string = currentWeekStart()): AppDatabase {
  const at = nowIso(), by = getActor()
  const checks: AppDatabase['shopping']['checks'] = {}
  for (const c of Object.values(db.shopping.checks)) if (c.hidden && !c.deleted && c.updatedAt >= db.shopping.resetAt) checks[c.key] = { ...c, updatedAt: at }
  for (const l of buildShoppingList(db, undefined, true, weekStart)) {
    const key = checkKey(l.key, weekStart)
    checks[key] = { key, checked: false, hidden: true, gap: l.toBuy, by, updatedAt: at }
  }
  return touch({
    ...db,
    shopping: { checks, resetAt: at, extras: db.shopping.extras.map((e) => (e.deleted ? e : { ...e, deleted: true, updatedAt: at })) },
  }, at)
}

export function renameHouse(db: AppDatabase, name: string): AppDatabase {
  const at = nowIso()
  return touch({ ...db, houseName: name.trim() || db.houseName }, at)
}

/**
 * Più membri attivi con la stessa email (es. l'invitato è entrato prima che l'invito arrivasse su Drive e si è aggiunto da solo):
 * si tiene quello con più alimenti nel piano (a parità, il più vecchio) e gli altri diventano tombstone insieme al loro piano.
 */
export function dedupeMembersByEmail(db: AppDatabase): AppDatabase {
  const byMail = new Map<string, Member[]>()
  for (const m of liveMembers(db)) {
    const k = m.email?.trim().toLowerCase()
    if (k) byMail.set(k, [...(byMail.get(k) ?? []), m])
  }
  const items = (id: string) => allPlansOf(db, id).reduce((tot, p) => tot + p.days.reduce((n, d) => n + d.meals.reduce((k, m) => k + m.items.length, 0), 0), 0)
  const drop = new Set<string>()
  for (const list of byMail.values()) {
    if (list.length < 2) continue
    const [, ...rest] = [...list].sort((a, b) => items(b.id) - items(a.id) || a.updatedAt.localeCompare(b.updatedAt) || a.id.localeCompare(b.id))
    rest.forEach((m) => drop.add(m.id))
  }
  if (!drop.size) return db
  const at = nowIso()
  const plans = { ...db.plans }
  for (const id of drop) if (plans[id]) plans[id] = { ...plans[id], deleted: true, updatedAt: at }
  const weekPlans = Object.fromEntries(Object.entries(db.weekPlans ?? {}).map(([k, p]) => [k, drop.has(k.split('|')[0]) ? { ...p, deleted: true, updatedAt: at } : p]))
  return touch({ ...db, members: db.members.map((m) => (drop.has(m.id) ? { ...m, deleted: true, updatedAt: at } : m)), plans, weekPlans }, at)
}
