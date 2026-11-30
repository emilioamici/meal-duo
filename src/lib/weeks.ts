/** Settimane (lunedì → domenica) e date locali «AAAA-MM-GG»: niente fusi orari, solo il calendario del dispositivo. */
import { locale } from '../i18n'
import type { DayIndex } from '../types'

const p2 = (n: number) => String(n).padStart(2, '0')
export const isoOf = (d: Date): string => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
export const parseIso = (iso: string): Date => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1) }
export const isIso = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(parseIso(v).getTime()) && isoOf(parseIso(v)) === v

export const addDays = (iso: string, n: number): string => { const d = parseIso(iso); d.setDate(d.getDate() + n); return isoOf(d) }
/** Il lunedì della settimana di `d`. */
export const weekStartOf = (d: Date | string = new Date()): string => {
  const x = typeof d === 'string' ? parseIso(d) : d
  return isoOf(new Date(x.getFullYear(), x.getMonth(), x.getDate() - ((x.getDay() + 6) % 7)))
}
export const currentWeekStart = (): string => weekStartOf(new Date())
export const todayIso = (): string => isoOf(new Date())
export const dateOfDay = (weekStart: string, day: DayIndex): string => addDays(weekStart, day)
export const shiftWeek = (weekStart: string, n: number): string => addDays(weekStart, n * 7)

/** «23–29 nov» / «28 dic – 3 gen». */
export function weekLabel(weekStart: string): string {
  const a = parseIso(weekStart), b = parseIso(addDays(weekStart, 6))
  const day = new Intl.DateTimeFormat(locale(), { day: 'numeric' })
  const mon = new Intl.DateTimeFormat(locale(), { month: 'short' })
  return a.getMonth() === b.getMonth() ? `${day.format(a)}–${day.format(b)} ${mon.format(b)}` : `${day.format(a)} ${mon.format(a)} – ${day.format(b)} ${mon.format(b)}`
}
export const longDate = (iso: string): string => new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long', year: 'numeric' }).format(parseIso(iso))
/** Ogni data da `from` a `to` compresi (al massimo 800 giorni). */
export function eachDay(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length < 800; d = addDays(d, 1)) out.push(d)
  return out
}
export const dayIndexOf = (iso: string): DayIndex => (((parseIso(iso).getDay() + 6) % 7) as DayIndex)
