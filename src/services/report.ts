import type { AppDatabase } from '../types'
import { buildXlsx, type Cell, type Sheet } from '../lib/xlsx'
import { foodTotals, historyBetween, supplementHistoryBetween, type HistoryOptions } from './history'
import { dayLong, t } from '../i18n'
import { longDate } from '../lib/weeks'

export type ReportScope = 'both' | 'meals' | 'supplements'

export interface ReportOptions extends HistoryOptions { generatedAt?: Date; scope?: ReportScope }

/** Il report «cosa ho mangiato» da `from` a `to` (compresi) in un file Excel: pasti, integratori o entrambi. */
export function buildReport(db: AppDatabase, o: ReportOptions): { bytes: Uint8Array; filename: string; rows: number } {
  const scope: ReportScope = o.scope ?? 'both'
  const withMeals = scope !== 'supplements'
  const withSupps = scope !== 'meals'

  const meals = withMeals ? historyBetween(db, o) : []
  const supps = withSupps ? supplementHistoryBetween(db, o) : []

  const mark = (done: boolean, approx: boolean) => (!done ? t('Non segnato') : approx ? t('Ricostruito dal piano') : '')
  const detail: Cell[][] = [[t('Data'), t('Giorno'), t('Persona'), t('Pasto'), t('Alimento'), t('Categoria'), t('Quantità'), t('Unità'), t('Completato'), t('Nota')]]
  for (const m of meals) {
    const head = [{ date: m.date }, dayLong(m.day), m.memberName, m.mealName || t('Pasto')] as Cell[]
    const tail = [m.done ? t('Sì') : t('No'), mark(m.done, m.approx)]
    if (m.items.length === 0) detail.push([...head, null, null, null, null, ...tail])
    for (const i of m.items) detail.push([...head, i.name, t(i.category), i.quantity, i.unit, ...tail])
  }
  const totals: Cell[][] = [[t('Alimento'), t('Categoria'), t('Totale'), t('Unità'), t('Pasti')]]
  for (const f of foodTotals(meals)) totals.push([f.name, t(f.category), f.quantity, f.unit, f.meals])

  const suppRows: Cell[][] = [[t('Data'), t('Giorno'), t('Persona'), t('Integratore'), t('Dose'), t('Orario'), t('Preso'), t('Ora assunzione'), t('Nota')]]
  for (const s of supps) {
    const takenTime = s.takenAt ? new Date(s.takenAt).toISOString().slice(11, 16) : null
    suppRows.push([
      { date: s.date },
      dayLong(s.day),
      s.memberName,
      s.name,
      s.dose ?? null,
      s.time ?? null,
      s.taken ? t('Sì') : t('No'),
      takenTime,
      s.extra ? t('dose in più') : !s.taken ? t('Non segnato') : null,
    ])
  }

  const done = meals.filter((m) => m.done).length
  const suppsTaken = supps.filter((s) => s.taken).length
  const info: Cell[][] = [
    [t('Report Meal Duo'), ''],
    [t('Periodo'), `${longDate(o.from)} – ${longDate(o.to)}`],
    [t('Persone'), (o.memberIds ? db.members.filter((m) => o.memberIds!.includes(m.id)) : db.members.filter((m) => !m.deleted)).map((m) => m.name).join(', ')],
    ...(withMeals ? [[t('Pasti completati'), done], [t('Pasti non segnati'), meals.length - done]] as Cell[][] : []),
    ...(withSupps ? [[t('Integratori presi'), suppsTaken], [t('Integratori non segnati'), supps.length - suppsTaken]] as Cell[][] : []),
    [t('Generato il'), { date: (o.generatedAt ?? new Date()).toISOString().slice(0, 10) }],
    [t('Note'), t('Conta solo ciò che è stato segnato come completato. I pasti completati prima della versione 1.0.32 non hanno l\'istantanea e sono ricostruiti dal piano di quella settimana (colonna Nota): possono differire da ciò che è stato davvero mangiato.')],
  ]

  const sheets: Sheet[] = [
    ...(withMeals ? [
      { name: t('Pasti'), rows: detail, widths: [12, 12, 14, 18, 26, 22, 10, 8, 12, 24] },
      { name: t('Totali per alimento'), rows: totals, widths: [28, 22, 12, 8, 8] },
    ] : []),
    ...(withSupps ? [
      { name: t('Integratori'), rows: suppRows, widths: [12, 12, 14, 24, 18, 10, 10, 14, 18] },
    ] : []),
    { name: t('Info'), rows: info, widths: [24, 90] },
  ]
  const rows = (withMeals ? detail.length - 1 : 0) + (withSupps ? suppRows.length - 1 : 0)
  return { bytes: buildXlsx(sheets), filename: `meal-duo-${o.from}_${o.to}.xlsx`, rows }
}
