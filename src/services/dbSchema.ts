/** Validazione/normalizzazione difensiva di un database letto da Drive o da localStorage. */
import type { AppDatabase, Supplement, SupplementLog, DayPlan, FoodCategory, FoodVariant, Meal, MealItem, MealTemplate, PantryState, PlanSettings, WeeklyPlan } from '../types'
import { isIso } from '../lib/weeks'
import { DAY_INDEXES } from '../types'
import { EPOCH, emptyDay } from './dbOps'
import { FOOD_CATEGORIES } from '../lib/foodMatch'
import { uid } from '../lib/ids'

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : d)
const by = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined)
const iso = (v: unknown): string => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : EPOCH)

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined)

function parseVariants(v: unknown): FoodVariant[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out = v.filter(isObj).flatMap((x) => {
    const amount = num(x.amount), variantAmount = num(x.variantAmount)
    return typeof x.foodId === 'string' && x.foodId && amount && variantAmount ? [{ foodId: x.foodId, amount, variantAmount }] : []
  })
  return out.length ? out : undefined
}

function parsePantry(raw: unknown): PantryState {
  const p = isObj(raw) ? raw : {}
  const rec = (v: unknown) => (isObj(v) ? Object.entries(v).filter((e): e is [string, Record<string, unknown>] => isObj(e[1])) : [])
  const base = (o: Record<string, unknown>) => ({ by: by(o.by), updatedAt: iso(o.updatedAt), deleted: o.deleted === true ? true : undefined })
  const purchases: PantryState['purchases'] = {}
  for (const [k, o] of rec(p.purchases)) {
    const quantity = num(o.quantity)
    if (typeof o.foodId === 'string' && o.foodId && quantity) purchases[k] = { key: k, foodId: o.foodId, unit: str(o.unit, 'g'), quantity, ...base(o) }
  }
  const adjustments: PantryState['adjustments'] = {}
  for (const [k, o] of rec(p.adjustments)) {
    if (typeof o.foodId === 'string' && o.foodId && typeof o.quantity === 'number' && Number.isFinite(o.quantity)) adjustments[k] = { id: k, foodId: o.foodId, unit: str(o.unit, 'g'), quantity: o.quantity, ...base(o) }
  }
  const snapshot = (o: Record<string, unknown>) => {
    const items = Array.isArray(o.items) ? o.items.filter(isObj).flatMap((c) => {
      const quantity = num(c.quantity)
      return typeof c.foodId === 'string' && c.foodId && quantity ? [{ foodId: c.foodId, quantity, unit: str(c.unit, 'g') }] : []
    }) : undefined
    return { name: typeof o.name === 'string' && o.name ? o.name : undefined, items: items && items.length ? items : undefined }
  }
  const meals: PantryState['meals'] = {}
  for (const [k, o] of rec(p.meals)) {
    const consumed = (Array.isArray(o.consumed) ? o.consumed : []).filter(isObj).flatMap((c) => {
      const quantity = num(c.quantity)
      return typeof c.foodId === 'string' && c.foodId && quantity ? [{ foodId: c.foodId, unit: str(c.unit, 'g'), quantity }] : []
    })
    meals[k] = { key: k, memberId: str(o.memberId), date: str(o.date), mealId: str(o.mealId), done: o.done === true, consumed, missing: typeof o.missing === 'number' && o.missing > 0 ? o.missing : undefined, ...snapshot(o), ...base(o) }
  }
  return { purchases, adjustments, meals }
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
const SUPP_ICONS = new Set(['pill', 'tablet', 'powder', 'drop', 'liquid'])

function parseSupplements(raw: unknown): { supplements: Record<string, Supplement>; supplementLogs: Record<string, SupplementLog> } {
  const r = isObj(raw) ? raw : {}
  const base = (o: Record<string, unknown>) => ({ by: by(o.by), updatedAt: iso(o.updatedAt), deleted: o.deleted === true ? true : undefined })
  const supplements: Record<string, Supplement> = {}
  if (isObj(r.supplements)) for (const [id, o] of Object.entries(r.supplements)) {
    if (!isObj(o) || typeof o.memberId !== 'string' || !o.memberId) continue
    const times = Array.isArray(o.times) ? [...new Set(o.times.filter((x): x is string => typeof x === 'string' && HHMM.test(x)))].sort() : []
    const days = Array.isArray(o.days) ? [...new Set(o.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : []
    const stock = typeof o.stock === 'number' && Number.isFinite(o.stock) && o.stock >= 0 ? o.stock : undefined
    const icon = typeof o.icon === 'string' && SUPP_ICONS.has(o.icon) ? (o.icon as Supplement['icon']) : undefined
    supplements[id] = {
      id, memberId: o.memberId, name: str(o.name, 'Integratore') || 'Integratore',
      ...(icon ? { icon } : {}),
      dose: typeof o.dose === 'string' && o.dose ? o.dose : undefined,
      times, days: days.length === 7 ? [] : days, remind: o.remind === true, paused: o.paused === true ? true : undefined,
      stock, stockAt: stock !== undefined ? iso(o.stockAt) : undefined, lowAt: num(o.lowAt),
      notes: typeof o.notes === 'string' && o.notes ? o.notes : undefined, since: isIso(o.since) ? o.since : '2000-01-01',
      ...base(o),
    }
  }
  const supplementLogs: Record<string, SupplementLog> = {}
  if (isObj(r.supplementLogs)) for (const [k, o] of Object.entries(r.supplementLogs)) {
    if (!isObj(o) || typeof o.supplementId !== 'string' || !isIso(o.date)) continue
    supplementLogs[k] = { key: k, supplementId: o.supplementId, memberId: str(o.memberId), date: o.date, slot: str(o.slot, '0'), takenAt: iso(o.takenAt), taken: o.taken === true, ...base(o) }
  }
  return { supplements, supplementLogs }
}

export function parseDb(raw: unknown): AppDatabase {
  if (!isObj(raw) || raw.schema !== 'meal-duo-db') throw new Error('Il file non è un database Meal Duo valido.')

  const members = (Array.isArray(raw.members) ? raw.members : []).filter(isObj).map((m) => ({
    id: str(m.id) || uid('mem'),
    name: str(m.name, 'Membro'),
    color: str(m.color, '#c9692a'),
    email: typeof m.email === 'string' && m.email ? m.email : undefined,
    joinedAt: typeof m.joinedAt === 'string' && m.joinedAt ? m.joinedAt : undefined,
    by: by(m.by),
    updatedAt: iso(m.updatedAt),
    deleted: m.deleted === true ? true : undefined,
  }))

  const foodCatalog = (Array.isArray(raw.foodCatalog) ? raw.foodCatalog : []).filter(isObj).map((f) => ({
    id: str(f.id) || uid('food'),
    name: str(f.name, 'Alimento'),
    unit: str(f.unit, 'g'),
    category: (FOOD_CATEGORIES.includes(f.category as FoodCategory) ? f.category : 'Surgelati e altro') as FoodCategory,
    aliases: Array.isArray(f.aliases) ? f.aliases.filter((a): a is string => typeof a === 'string') : undefined,
    variants: parseVariants(f.variants),
    distinct: Array.isArray(f.distinct) && f.distinct.some((x) => typeof x === 'string') ? f.distinct.filter((x): x is string => typeof x === 'string') : undefined,
    minStock: num(f.minStock),
    by: by(f.by),
    updatedAt: iso(f.updatedAt),
    deleted: f.deleted === true ? true : undefined,
  }))

  const parsePlan = (memberId: string, p: Record<string, unknown>): WeeklyPlan => {
    const srcDays = Array.isArray(p.days) ? p.days : []
    const days: DayPlan[] = DAY_INDEXES.map((i) => {
      const d = srcDays[i]
      if (!isObj(d)) return emptyDay(EPOCH, [])
      const meals: Meal[] = (Array.isArray(d.meals) ? d.meals : []).filter(isObj).map((m) => ({
        id: str(m.id) || uid('meal'),
        name: str(m.name, 'Pasto'),
        items: (Array.isArray(m.items) ? m.items : []).filter(isObj).map((it) => ({
          id: str(it.id) || uid('it'),
          foodId: str(it.foodId),
          quantity: typeof it.quantity === 'number' && Number.isFinite(it.quantity) ? it.quantity : 0,
          unit: str(it.unit, 'g'),
        })),
      }))
      return { meals, updatedAt: iso(d.updatedAt), by: by(d.by), deleted: d.deleted === true ? true : undefined }
    })
    return { memberId, days, updatedAt: iso(p.updatedAt), by: by(p.by), deleted: p.deleted === true ? true : undefined, override: p.override === true ? true : undefined }
  }
  const plans: Record<string, WeeklyPlan> = {}
  if (isObj(raw.plans)) for (const [memberId, p] of Object.entries(raw.plans)) if (isObj(p)) plans[memberId] = parsePlan(memberId, p)
  const weekPlans: Record<string, WeeklyPlan> = {}
  if (isObj(raw.weekPlans)) for (const [k, p] of Object.entries(raw.weekPlans)) {
    const m = /^(.+)\|(\d{4}-\d{2}-\d{2})$/.exec(k)
    if (m && isObj(p) && isIso(m[2])) weekPlans[k] = parsePlan(m[1], p)
  }
  const planSettings: Record<string, PlanSettings> = {}
  if (isObj(raw.planSettings)) for (const [memberId, o] of Object.entries(raw.planSettings)) {
    if (!isObj(o) || (o.mode !== 'recurring' && o.mode !== 'weekly')) continue
    planSettings[memberId] = { memberId, mode: o.mode, endDate: isIso(o.endDate) ? o.endDate : undefined, by: by(o.by), updatedAt: iso(o.updatedAt), deleted: o.deleted === true ? true : undefined }
  }

  const sh = isObj(raw.shopping) ? raw.shopping : {}
  const checks: AppDatabase['shopping']['checks'] = {}
  if (isObj(sh.checks)) {
    for (const [k, c] of Object.entries(sh.checks)) {
      if (isObj(c)) checks[k] = { key: k, checked: c.checked === true, hidden: c.hidden === true ? true : undefined, gap: num(c.gap) ?? undefined, purchase: typeof c.purchase === 'string' && c.purchase ? c.purchase : undefined, by: by(c.by), updatedAt: iso(c.updatedAt), deleted: c.deleted === true ? true : undefined }
    }
  }
  const extras = (Array.isArray(sh.extras) ? sh.extras : []).filter(isObj).map((e) => ({
    id: str(e.id) || uid('x'),
    name: str(e.name, 'Voce'),
    quantity: typeof e.quantity === 'string' && e.quantity ? e.quantity : undefined,
    checked: e.checked === true,
    by: by(e.by),
    updatedAt: iso(e.updatedAt),
    deleted: e.deleted === true ? true : undefined,
  }))

  const mealTemplates: Record<string, MealTemplate> = {}
  if (isObj(raw.mealTemplates)) for (const [id, o] of Object.entries(raw.mealTemplates)) {
    if (!isObj(o)) continue
    const items: MealItem[] = (Array.isArray(o.items) ? o.items : []).filter(isObj).map((it) => ({
      id: str(it.id) || uid('it'),
      foodId: str(it.foodId),
      quantity: typeof it.quantity === 'number' && Number.isFinite(it.quantity) ? it.quantity : 0,
      unit: str(it.unit, 'g'),
    }))
    mealTemplates[id] = { id, name: str(o.name, 'Pasto'), items, by: by(o.by), updatedAt: iso(o.updatedAt), deleted: o.deleted === true ? true : undefined }
  }

  return {
    schema: 'meal-duo-db',
    version: 1,
    houseName: str(raw.houseName, 'La nostra famiglia'),
    members,
    foodCatalog,
    plans,
    planSettings,
    weekPlans,
    ...(Object.keys(mealTemplates).length ? { mealTemplates } : {}),
    shopping: { checks, extras, resetAt: iso(sh.resetAt) },
    pantry: parsePantry(raw.pantry),
    ...parseSupplements(raw),
    lastUpdated: iso(raw.lastUpdated),
  }
}
