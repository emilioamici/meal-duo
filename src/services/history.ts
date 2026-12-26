/**
 * Storico: cosa è stato mangiato in un periodo. Si legge dai pasti segnati come completati; al completamento si conserva un'istantanea
 * del pasto (nome e alimenti), quindi lo storico non cambia se poi il piano viene modificato. I pasti completati prima di questa
 * funzione non hanno l'istantanea: si ricostruiscono dal piano di quella settimana (o, se non c'è più, da ciò che è uscito dalla dispensa)
 * e sono segnati `approx`.
 */
import type { AppDatabase, DayIndex, FoodCategory } from '../types'
import { toBase, round2 } from '../lib/units'
import { dayIndexOf, eachDay, todayIso, weekStartOf } from '../lib/weeks'
import { dayPlan } from './planning'
import { mealKey } from './pantry'

export interface EatenItem { foodId: string; name: string; category: FoodCategory; quantity: number; unit: string }
export interface EatenMeal {
  date: string
  day: DayIndex
  memberId: string
  memberName: string
  mealName: string
  /** true = segnato come completato; false = previsto ma non segnato (solo con `includeUnticked`) */
  done: boolean
  items: EatenItem[]
  /** ricostruito dal piano perché il completamento è anteriore all'istantanea */
  approx: boolean
}
export interface HistoryOptions { from: string; to: string; memberIds?: string[]; includeUnticked?: boolean }

export function historyBetween(db: AppDatabase, o: HistoryOptions): EatenMeal[] {
  const members = db.members.filter((m) => !m.deleted && (!o.memberIds || o.memberIds.includes(m.id)))
  const order = new Map(members.map((m, i) => [m.id, i]))
  const foods = new Map(db.foodCatalog.map((f) => [f.id, f]))
  const item = (foodId: string, quantity: number, unit: string): EatenItem => {
    const f = foods.get(foodId)
    return { foodId, name: f?.name ?? '?', category: f?.category ?? 'Surgelati e altro', quantity, unit }
  }
  const out: (EatenMeal & { sort: number })[] = []

  for (const log of Object.values(db.pantry.meals)) {
    if (!log.done || log.deleted || log.date < o.from || log.date > o.to || !order.has(log.memberId)) continue
    const day = dayIndexOf(log.date)
    const planned = dayPlan(db, log.memberId, weekStartOf(log.date), day)?.meals
    const meal = planned?.find((m) => m.id === log.mealId)
    let items: EatenItem[]
    let approx = false
    if (log.items) items = log.items.map((i) => item(i.foodId, i.quantity, i.unit))
    else {
      approx = true
      items = meal ? meal.items.filter((i) => i.quantity > 0).map((i) => item(i.foodId, i.quantity, i.unit)) : log.consumed.map((c) => item(c.foodId, c.quantity, c.unit))
    }
    out.push({ date: log.date, day, memberId: log.memberId, memberName: db.members.find((m) => m.id === log.memberId)?.name ?? '?', mealName: log.name ?? meal?.name ?? '', done: true, items, approx, sort: planned ? planned.findIndex((m) => m.id === log.mealId) : 99 })
  }

  if (o.includeUnticked) {
    const last = o.to < todayIso() ? o.to : todayIso()
    for (const date of eachDay(o.from, last)) {
      const day = dayIndexOf(date)
      for (const m of members) {
        const meals = dayPlan(db, m.id, weekStartOf(date), day)?.meals ?? []
        meals.forEach((meal, idx) => {
          if (meal.items.length === 0 || db.pantry.meals[mealKey(m.id, date, meal.id)]?.done) return
          out.push({ date, day, memberId: m.id, memberName: m.name, mealName: meal.name, done: false, items: meal.items.filter((i) => i.quantity > 0).map((i) => item(i.foodId, i.quantity, i.unit)), approx: false, sort: idx })
        })
      }
    }
  }

  return out
    .sort((a, b) => a.date.localeCompare(b.date) || (order.get(a.memberId) ?? 0) - (order.get(b.memberId) ?? 0) || a.sort - b.sort || a.mealName.localeCompare(b.mealName))
    .map(({ sort: _s, ...rest }) => rest)
}

export interface FoodTotal { foodId: string; name: string; category: FoodCategory; unit: string; quantity: number; meals: number }

/** Totali per alimento (e unità base) dei soli pasti completati. */
export function foodTotals(meals: EatenMeal[]): FoodTotal[] {
  const acc = new Map<string, FoodTotal>()
  for (const m of meals) {
    if (!m.done) continue
    const seen = new Set<string>()
    for (const i of m.items) {
      const b = toBase(i.quantity, i.unit)
      const key = `${i.foodId}|${b.unit}`
      const cur = acc.get(key) ?? { foodId: i.foodId, name: i.name, category: i.category, unit: b.unit, quantity: 0, meals: 0 }
      cur.quantity += b.quantity
      if (!seen.has(key)) { cur.meals++; seen.add(key) }
      acc.set(key, cur)
    }
  }
  return [...acc.values()].map((x) => ({ ...x, quantity: round2(x.quantity) })).sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, 'it'))
}

export interface EatenSupplement {
  date: string
  day: DayIndex
  memberId: string
  memberName: string
  supplementId: string
  name: string
  dose?: string
  time: string | null
  taken: boolean
  takenAt?: string
  extra: boolean
}

/** Storico degli integratori presi in un periodo (e, con `includeUnticked`, anche le dosi previste ma non prese). */
export function supplementHistoryBetween(db: AppDatabase, o: HistoryOptions): EatenSupplement[] {
  const members = db.members.filter((m) => !m.deleted && (!o.memberIds || o.memberIds.includes(m.id)))
  const order = new Map(members.map((m, i) => [m.id, i]))
  const memberName = (id: string) => db.members.find((m) => m.id === id)?.name ?? '?'
  const out: EatenSupplement[] = []
  const seen = new Set<string>()

  for (const log of Object.values(db.supplementLogs ?? {})) {
    if (!log.taken || log.deleted || log.date < o.from || log.date > o.to || !order.has(log.memberId)) continue
    const supp = db.supplements?.[log.supplementId]
    const idx = /^\d+$/.test(log.slot) ? Number(log.slot) : -1
    const time = idx >= 0 && supp?.times[idx] ? supp.times[idx] : null
    out.push({
      date: log.date,
      day: dayIndexOf(log.date),
      memberId: log.memberId,
      memberName: memberName(log.memberId),
      supplementId: log.supplementId,
      name: supp?.name ?? '?',
      dose: supp?.dose,
      time,
      taken: true,
      takenAt: log.takenAt,
      extra: log.slot.startsWith('x'),
    })
    seen.add(`${log.supplementId}|${log.date}|${log.slot}`)
  }

  if (o.includeUnticked) {
    const last = o.to < todayIso() ? o.to : todayIso()
    for (const date of eachDay(o.from, last)) {
      const day = dayIndexOf(date)
      for (const m of members) {
        for (const s of Object.values(db.supplements ?? {})) {
          if (s.deleted || s.paused || s.memberId !== m.id || date < s.since) continue
          if (s.days.length > 0 && !s.days.includes(day)) continue
          const slots = s.times.length ? s.times.map((time, i) => ({ slot: String(i), time })) : [{ slot: '0', time: null }]
          for (const { slot, time } of slots) {
            if (seen.has(`${s.id}|${date}|${slot}`)) continue
            out.push({
              date,
              day,
              memberId: m.id,
              memberName: m.name,
              supplementId: s.id,
              name: s.name,
              dose: s.dose,
              time,
              taken: false,
              extra: false,
            })
          }
        }
      }
    }
  }

  return out.sort((a, b) =>
    a.date.localeCompare(b.date)
    || (order.get(a.memberId) ?? 0) - (order.get(b.memberId) ?? 0)
    || (a.time ?? '99:99').localeCompare(b.time ?? '99:99')
    || a.name.localeCompare(b.name, 'it'),
  )
}
