/**
 * Integratori: cosa prendere oggi, registro delle assunzioni, scorte e promemoria.
 * Funzioni pure sul database (come dbOps): ogni modifica aggiorna `updatedAt` dei record toccati, così il merge non perde nulla.
 */
import type { AppDatabase, Supplement, SupplementLog } from '../types'
import { nowIso, uid } from '../lib/ids'
import { getActor } from '../lib/actor'
import { addDays, dayIndexOf, todayIso } from '../lib/weeks'

export interface Dose {
  supplement: Supplement
  /** '0', '1'… (indice dell'orario) */
  slot: string
  /** HH:MM, null = senza orario */
  time: string | null
  log?: SupplementLog
  taken: boolean
}

const firstTime = (s: Supplement) => s.times[0] ?? '99:99'

/** Integratori (non cancellati) di un membro, in ordine di orario e poi di nome. */
export const supplementsOf = (db: AppDatabase, memberId: string): Supplement[] =>
  Object.values(db.supplements ?? {})
    .filter((s) => !s.deleted && s.memberId === memberId)
    .sort((a, b) => firstTime(a).localeCompare(firstTime(b)) || a.name.localeCompare(b.name))

export const logKey = (supplementId: string, date: string, slot: string): string => `${supplementId}|${date}|${slot}`

/** Va preso in quella data? (giorni scelti, in pausa, non ancora iniziato) */
export const dueOn = (s: Supplement, date: string): boolean =>
  !s.paused && date >= s.since && (s.days.length === 0 || s.days.includes(dayIndexOf(date)))

export const slotsOf = (s: Supplement): { slot: string; time: string | null }[] =>
  s.times.length ? s.times.map((time, i) => ({ slot: String(i), time })) : [{ slot: '0', time: null }]

/** Le dosi previste in una data (con quelle già prese), ordinate per orario. */
export function dosesOn(db: AppDatabase, memberId: string, date: string): Dose[] {
  const out: Dose[] = []
  for (const s of supplementsOf(db, memberId)) {
    if (!dueOn(s, date)) continue
    for (const { slot, time } of slotsOf(s)) {
      const log = db.supplementLogs?.[logKey(s.id, date, slot)]
      out.push({ supplement: s, slot, time, log, taken: !!log && log.taken && !log.deleted })
    }
  }
  return out.sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99') || a.supplement.name.localeCompare(b.supplement.name))
}

/** Assunzioni registrate (non annullate) di un integratore, dalla più recente. */
export const intakesOf = (db: AppDatabase, supplementId: string): SupplementLog[] =>
  Object.values(db.supplementLogs ?? {})
    .filter((l) => l.supplementId === supplementId && l.taken && !l.deleted)
    .sort((a, b) => b.takenAt.localeCompare(a.takenAt))

export const lastIntake = (db: AppDatabase, supplementId: string): SupplementLog | undefined => intakesOf(db, supplementId)[0]

/** Dosi rimaste (null = scorte non tracciate): quelle contate meno le assunzioni registrate dopo il conteggio. */
export function stockLeft(db: AppDatabase, s: Supplement): number | null {
  if (s.stock === undefined) return null
  const since = s.stockAt ?? ''
  const used = intakesOf(db, s.id).filter((l) => l.takenAt >= since).length
  return Math.max(0, s.stock - used)
}

export const DEFAULT_LOW_AT = 7
export const isLow = (db: AppDatabase, s: Supplement): boolean => {
  const left = stockLeft(db, s)
  return left !== null && left <= (s.lowAt ?? DEFAULT_LOW_AT)
}

/** Quante dosi previste sono state prese negli ultimi `days` giorni (oggi compreso, solo le date da quando si prende). */
export function adherence(db: AppDatabase, s: Supplement, days = 30, today = todayIso()): { due: number; taken: number } {
  let due = 0, taken = 0
  for (let i = 0; i < days; i++) {
    const date = addDays(today, -i)
    if (!dueOn(s, date)) continue
    for (const { slot } of slotsOf(s)) {
      due++
      const l = db.supplementLogs?.[logKey(s.id, date, slot)]
      if (l && l.taken && !l.deleted) taken++
    }
  }
  return { due, taken }
}

/* ---------------- modifiche ---------------- */

const touch = (db: AppDatabase, at: string): AppDatabase => ({ ...db, lastUpdated: at })

export type SupplementInput = Pick<Supplement, 'name' | 'times' | 'days' | 'remind'> & Partial<Pick<Supplement, 'icon' | 'dose' | 'paused' | 'lowAt' | 'notes'>> & {
  /** dosi che ci sono adesso (null = non tracciare le scorte, undefined = lascia com'è) */
  stockNow?: number | null
}

/** Crea (senza `id`) o aggiorna un integratore. */
export function saveSupplement(db: AppDatabase, memberId: string, input: SupplementInput, id?: string): { db: AppDatabase; supplement: Supplement } {
  const at = nowIso()
  const prev = id ? db.supplements?.[id] : undefined
  const times = [...new Set(input.times.filter((x) => /^([01]\d|2[0-3]):[0-5]\d$/.test(x)))].sort()
  const days = [...new Set(input.days)].sort()
  const s: Supplement = {
    id: prev?.id ?? uid('supp'),
    memberId: prev?.memberId ?? memberId,
    name: input.name.trim() || prev?.name || 'Integratore',
    icon: input.icon && input.icon !== 'pill' ? input.icon : undefined,
    dose: input.dose?.trim() || undefined,
    times,
    days: days.length === 7 ? [] : days,
    remind: input.remind && times.length > 0,
    paused: input.paused || undefined,
    lowAt: input.lowAt && input.lowAt > 0 ? input.lowAt : undefined,
    notes: input.notes?.trim() || undefined,
    since: prev?.since ?? todayIso(),
    stock: prev?.stock,
    stockAt: prev?.stockAt,
    updatedAt: at,
    by: getActor(),
  }
  if (input.stockNow === null) { s.stock = undefined; s.stockAt = undefined }
  else if (input.stockNow !== undefined) {
    const current = prev ? stockLeft(db, prev) : null
    if (current !== input.stockNow) { s.stock = Math.max(0, Math.round(input.stockNow)); s.stockAt = at }
  }
  return { db: touch({ ...db, supplements: { ...db.supplements, [s.id]: s } }, at), supplement: s }
}

/** Cancella l'integratore (tombstone); lo storico delle assunzioni resta nel file. */
export function deleteSupplement(db: AppDatabase, id: string): AppDatabase {
  const s = db.supplements?.[id]
  if (!s) return db
  const at = nowIso()
  return touch({ ...db, supplements: { ...db.supplements, [id]: { ...s, deleted: true, updatedAt: at, by: getActor() } } }, at)
}

/** Segna (o annulla) una dose prevista. `takenAt` permette di correggere l'ora («l'ho preso alle 8»). */
export function setDoseTaken(db: AppDatabase, s: Supplement, date: string, slot: string, taken: boolean, takenAt: string = nowIso()): AppDatabase {
  const key = logKey(s.id, date, slot)
  const prev = db.supplementLogs?.[key]
  const at = nowIso()
  const log: SupplementLog = { key, supplementId: s.id, memberId: s.memberId, date, slot, takenAt: taken ? takenAt : prev?.takenAt ?? takenAt, taken, updatedAt: at, by: getActor() }
  return touch({ ...db, supplementLogs: { ...db.supplementLogs, [key]: log } }, at)
}

/** Una dose in più, fuori dagli orari previsti. */
export function addExtraDose(db: AppDatabase, s: Supplement, takenAt: string = nowIso(), date: string = todayIso()): AppDatabase {
  return setDoseTaken(db, s, date, `x${Date.parse(takenAt).toString(36)}`, true, takenAt)
}

/** Annulla un'assunzione qualsiasi dello storico. */
export function undoIntake(db: AppDatabase, key: string): AppDatabase {
  const l = db.supplementLogs?.[key]
  if (!l) return db
  const at = nowIso()
  return touch({ ...db, supplementLogs: { ...db.supplementLogs, [key]: { ...l, taken: false, updatedAt: at, by: getActor() } } }, at)
}

/* ---------------- promemoria (Worker) ---------------- */

export interface SuppRule { id: string; suppId: string; name: string; dose: string; slot: string; time: string; days: number[] }

/** Le regole da mandare al server delle notifiche per i promemoria degli integratori di `memberId` (uno per orario). */
export function suppReminderRules(db: AppDatabase, memberId: string): SuppRule[] {
  const out: SuppRule[] = []
  for (const s of supplementsOf(db, memberId)) {
    if (!s.remind || s.paused) continue
    s.times.forEach((time, i) => out.push({ id: `s${i}-${s.id}`.slice(0, 40), suppId: s.id, name: s.name, dose: s.dose ?? '', slot: String(i), time, days: s.days }))
  }
  return out
}
