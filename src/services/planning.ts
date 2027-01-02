/**
 * «Il piano del membro M nel giorno D»: l'unico punto che sa se vale la settimana tipo (piano ricorrente, con la sua data di fine)
 * o il piano di quella singola settimana. Tutto ciò che legge i piani (oggi, settimana, spesa, storico, promemoria) passa da qui.
 */
import type { AppDatabase, DayIndex, DayPlan, PlanSettings, WeeklyPlan } from '../types'
import { DAY_INDEXES } from '../types'
import { dateOfDay, parseIso } from '../lib/weeks'
import { normalizeName } from '../lib/foodMatch'
import { round2, toBase } from '../lib/units'
import { mealKey } from './pantry'

export const weekPlanKey = (memberId: string, weekStart: string): string => `${memberId}|${weekStart}`

export const planSettings = (db: AppDatabase, memberId: string): Pick<PlanSettings, 'mode' | 'endDate'> => {
  const s = db.planSettings?.[memberId]
  return s && !s.deleted ? { mode: s.mode, endDate: s.endDate } : { mode: 'recurring' }
}

/**
 * Con il piano ricorrente, quella settimana ha un piano tutto suo (importato per date precise)? I piani settimanali rimasti dalla
 * modalità «una settimana alla volta» non hanno `override` e non contano.
 */
export function hasOverride(db: AppDatabase, memberId: string, weekStart: string): boolean {
  const p = db.weekPlans?.[weekPlanKey(memberId, weekStart)]
  return planSettings(db, memberId).mode === 'recurring' && !!p && !p.deleted && !!p.override
}

/** Il record del piano che vale per quella settimana (null se in «una settimana alla volta» non c'è ancora). */
export function planRecord(db: AppDatabase, memberId: string, weekStart: string): WeeklyPlan | null {
  const { mode } = planSettings(db, memberId)
  const p = mode === 'weekly' || hasOverride(db, memberId, weekStart) ? db.weekPlans?.[weekPlanKey(memberId, weekStart)] : db.plans[memberId]
  return p && !p.deleted ? p : null
}

/** La data del giorno `day` è dopo la fine del piano ricorrente? (la fine è compresa: l'ultimo giorno vale; una settimana con un piano suo non finisce) */
export function afterEnd(db: AppDatabase, memberId: string, weekStart: string, day: DayIndex): boolean {
  const { mode, endDate } = planSettings(db, memberId)
  return mode === 'recurring' && !!endDate && dateOfDay(weekStart, day) > endDate && !hasOverride(db, memberId, weekStart)
}

/** Il giorno del piano che vale (con i suoi pasti), o undefined: nessun piano per quella settimana, o piano terminato. */
export function dayPlan(db: AppDatabase, memberId: string, weekStart: string, day: DayIndex): DayPlan | undefined {
  if (afterEnd(db, memberId, weekStart, day)) return undefined
  const d = planRecord(db, memberId, weekStart)?.days[day]
  return d && !d.deleted ? d : undefined
}

export type WeekState = 'ok' | 'no-week-plan' | 'ended'
/** Com'è la settimana: con piano, senza piano (modalità settimanale) o interamente dopo la data di fine. */
export function weekState(db: AppDatabase, memberId: string, weekStart: string): WeekState {
  const { mode } = planSettings(db, memberId)
  if (mode === 'weekly') return planRecord(db, memberId, weekStart) ? 'ok' : 'no-week-plan'
  return DAY_INDEXES.every((d) => afterEnd(db, memberId, weekStart, d)) ? 'ended' : 'ok'
}

/** Tutti i record di piano di un membro (settimana tipo e settimane singole): per conteggi, unioni di alimenti, nomi dei pasti. */
export function allPlansOf(db: AppDatabase, memberId: string): WeeklyPlan[] {
  const out: WeeklyPlan[] = []
  const t = db.plans[memberId]
  if (t && !t.deleted) out.push(t)
  const prefix = `${memberId}|`
  for (const [k, p] of Object.entries(db.weekPlans ?? {})) if (k.startsWith(prefix) && !p.deleted) out.push(p)
  return out
}

/** Le settimane (lunedì) per cui il membro ha un piano proprio, dalla più recente: serve a «copia da una settimana passata». */
export function plannedWeeks(db: AppDatabase, memberId: string): string[] {
  const prefix = `${memberId}|`
  return Object.entries(db.weekPlans ?? {})
    .filter(([k, p]) => k.startsWith(prefix) && !p.deleted && p.days.some((d) => d.meals.some((m) => m.items.length > 0)))
    .map(([k]) => k.slice(prefix.length))
    .sort()
    .reverse()
}

export const dayDate = (weekStart: string, day: DayIndex): Date => parseIso(dateOfDay(weekStart, day))

export interface SharedMealItem {
  foodId: string
  name: string
  unit: string
  total: number
  perMember: { memberId: string; quantity: number }[]
}

export interface SharedMeal {
  key: string
  name: string
  members: { memberId: string; mealId: string; done: boolean }[]
  items: SharedMealItem[]
}

/** Aggrega i pasti del giorno tra tutti i membri attivi (per «Cuciniamo insieme»: dosi totali e per persona). */
export function buildSharedDayMeals(db: AppDatabase, weekStart: string, day: DayIndex): SharedMeal[] {
  const foods = new Map(db.foodCatalog.map((f) => [f.id, f]))
  const date = dateOfDay(weekStart, day)
  const meals = new Map<string, { name: string; members: { memberId: string; mealId: string; done: boolean }[]; acc: Map<string, { foodId: string; unit: string; total: number; per: Map<string, number> }> }>()
  const order: string[] = []

  for (const m of db.members) {
    if (m.deleted) continue
    const dp = dayPlan(db, m.id, weekStart, day)
    if (!dp) continue
    for (const meal of dp.meals) {
      if (meal.items.length === 0) continue
      const k = normalizeName(meal.name) || meal.name
      let g = meals.get(k)
      if (!g) {
        g = { name: meal.name, members: [], acc: new Map() }
        meals.set(k, g)
        order.push(k)
      }
      const done = !!db.pantry.meals[mealKey(m.id, date, meal.id)]?.done
      g.members.push({ memberId: m.id, mealId: meal.id, done })
      for (const it of meal.items) {
        if (!foods.has(it.foodId) || !(it.quantity > 0)) continue
        const base = toBase(it.quantity, it.unit)
        const itemKey = `${it.foodId}|${base.unit}`
        let a = g.acc.get(itemKey)
        if (!a) {
          a = { foodId: it.foodId, unit: base.unit, total: 0, per: new Map() }
          g.acc.set(itemKey, a)
        }
        a.total += base.quantity
        a.per.set(m.id, (a.per.get(m.id) ?? 0) + base.quantity)
      }
    }
  }

  return order.map((k) => {
    const g = meals.get(k)!
    const items: SharedMealItem[] = [...g.acc.values()]
      .map((a) => ({
        foodId: a.foodId,
        name: foods.get(a.foodId)?.name ?? '—',
        unit: a.unit,
        total: round2(a.total),
        perMember: [...a.per.entries()].map(([memberId, quantity]) => ({ memberId, quantity: round2(quantity) })),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'it'))
    return { key: k, name: g.name, members: g.members, items }
  })
}
