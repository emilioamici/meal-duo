import type { AppDatabase } from '../types'
import { buildXlsx, type Cell, type Sheet } from '../lib/xlsx'
import { foodTotals, historyBetween, type HistoryOptions } from './history'
import { dayLong, t } from '../i18n'
import { longDate } from '../lib/weeks'

export interface ReportOptions extends HistoryOptions { generatedAt?: Date }

/** Il report «cosa ho mangiato» da `from` a `to` (compresi) in un file Excel: dettaglio, totali per alimento e note. */
export function buildReport(db: AppDatabase, o: ReportOptions): { bytes: Uint8Array; filename: string; rows: number } {
  const meals = historyBetween(db, o)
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
  const done = meals.filter((m) => m.done).length
  const info: Cell[][] = [
    [t('Report Meal Duo'), ''],
    [t('Periodo'), `${longDate(o.from)} – ${longDate(o.to)}`],
    [t('Persone'), (o.memberIds ? db.members.filter((m) => o.memberIds!.includes(m.id)) : db.members.filter((m) => !m.deleted)).map((m) => m.name).join(', ')],
    [t('Pasti completati'), done],
    [t('Pasti non segnati'), meals.length - done],
    [t('Generato il'), { date: (o.generatedAt ?? new Date()).toISOString().slice(0, 10) }],
    [t('Note'), t('Conta solo ciò che è stato segnato come completato. I pasti completati prima della versione 1.0.32 non hanno l\'istantanea e sono ricostruiti dal piano di quella settimana (colonna Nota): possono differire da ciò che è stato davvero mangiato.')],
  ]
  const sheets: Sheet[] = [
    { name: t('Pasti'), rows: detail, widths: [12, 12, 14, 18, 26, 22, 10, 8, 12, 24] },
    { name: t('Totali per alimento'), rows: totals, widths: [28, 22, 12, 8, 8] },
    { name: t('Info'), rows: info, widths: [22, 90] },
  ]
  return { bytes: buildXlsx(sheets), filename: `meal-duo-${o.from}_${o.to}.xlsx`, rows: detail.length - 1 }
}
