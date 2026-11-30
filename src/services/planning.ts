/**
 * «Il piano del membro M nel giorno D»: l'unico punto che sa se vale la settimana tipo (piano ricorrente, con la sua data di fine)
 * o il piano di quella singola settimana. Tutto ciò che legge i piani (oggi, settimana, spesa, storico, promemoria) passa da qui.
 */
import type { AppDatabase, DayIndex, DayPlan, PlanSettings, WeeklyPlan } from '../types'
import { DAY_INDEXES } from '../types'
import { dateOfDay, parseIso } from '../lib/weeks'

export const weekPlanKey = (memberId: string, weekStart: string): string => `${memberId}|${weekStart}`

export const planSettings = (db: AppDatabase, memberId: string): Pick<PlanSettings, 'mode' | 'endDate'> => {
  const s = db.planSettings?.[memberId]
  return s && !s.deleted ? { mode: s.mode, endDate: s.endDate } : { mode: 'recurring' }
}

/** Il record del piano che vale per quella settimana (null se in «una settimana alla volta» non c'è ancora). */
export function planRecord(db: AppDatabase, memberId: string, weekStart: string): WeeklyPlan | null {
  const { mode } = planSettings(db, memberId)
  const p = mode === 'weekly' ? db.weekPlans?.[weekPlanKey(memberId, weekStart)] : db.plans[memberId]
  return p && !p.deleted ? p : null
}

/** La data del giorno `day` è dopo la fine del piano ricorrente? (la fine è compresa: l'ultimo giorno vale) */
export function afterEnd(db: AppDatabase, memberId: string, weekStart: string, day: DayIndex): boolean {
  const { mode, endDate } = planSettings(db, memberId)
  return mode === 'recurring' && !!endDate && dateOfDay(weekStart, day) > endDate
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
