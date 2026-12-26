import { useMemo, useState } from 'react'
import { TableView } from './icons'
import { CheckRow, SelectField, TextField } from './ui'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { historyBetween } from '../services/history'
import { buildReport } from '../services/report'
import { downloadBytes } from '../lib/files'
import { formatQuantity } from '../lib/units'
import { addDays, currentWeekStart, longDate, todayIso } from '../lib/weeks'
import { dayLong, t, tp } from '../i18n'

/** Cosa è stato mangiato nella settimana guardata: i pasti segnati come completati, giorno per giorno. */
export function HistoryPanel({ memberId, weekStart }: { memberId: string; weekStart: string }) {
  const { db } = useStore()
  const meals = useMemo(() => historyBetween(db, { from: weekStart, to: addDays(weekStart, 6), memberIds: [memberId] }), [db, memberId, weekStart])
  const days = [...new Set(meals.map((m) => m.date))]
  const approx = meals.some((m) => m.approx)
  if (meals.length === 0) {
    return (
      <div className="card card-outlined mt-3 p-6 text-center" data-testid="history-empty">
        <p className="font-medium">{t('Nessun pasto segnato in questa settimana')}</p>
        <p className="mt-1 text-body-medium text-on-surface-variant">{weekStart > currentWeekStart() ? t('Questa settimana non è ancora iniziata.') : t('Spunta i pasti da «Oggi» man mano che li mangi: compariranno qui.')}</p>
      </div>
    )
  }
  return (
    <div className="mt-3 space-y-3" data-testid="history-list">
      <p className="px-1 text-body-medium text-on-surface-variant">{tp(meals.length, '{n} pasto mangiato', '{n} pasti mangiati', { n: meals.length })}</p>
      {days.map((date) => (
        <section key={date} className="card card-filled p-4">
          <h2 className="px-1 text-title-small">{dayLong(meals.find((m) => m.date === date)!.day)} <span className="font-normal text-on-surface-variant">· {longDate(date)}</span></h2>
          <ul className="mt-1 divide-y divide-outline-variant">
            {meals.filter((m) => m.date === date).map((m, i) => (
              <li key={i} className="px-1 py-2">
                <p className="font-medium">{m.mealName}{m.approx && <span className="ml-2 text-label-small text-on-surface-variant">{t('ricostruito dal piano')}</span>}</p>
                <p className="text-body-medium text-on-surface-variant">{m.items.length === 0 ? t('Nessun alimento') : m.items.map((it) => `${it.name} ${formatQuantity(it.quantity, it.unit)}`).join(' · ')}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {approx && <p className="px-1 text-body-small text-on-surface-variant">{t('I pasti segnati prima della versione 1.0.32 sono ricostruiti dal piano di allora: le quantità possono differire.')}</p>}
    </div>
  )
}

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** Report scaricabile in Excel (.xlsx) per un periodo da–a. */
export function ReportCard({ memberId, bare = false }: { memberId: string; bare?: boolean }) {
  const { db, members } = useStore()
  const { showToast } = useUi()
  const [from, setFrom] = useState(() => addDays(currentWeekStart(), -7))
  const [to, setTo] = useState(() => addDays(currentWeekStart(), -1))
  const [who, setWho] = useState<string>(memberId)
  const [unticked, setUnticked] = useState(false)
  const invalid = !from || !to || from > to
  const run = () => {
    const r = buildReport(db, { from, to, memberIds: who === 'all' ? undefined : [who], includeUnticked: unticked })
    downloadBytes(r.filename, r.bytes, XLSX_MIME)
    showToast(r.rows === 0 ? t('Report scaricato: nessun pasto nel periodo') : tp(r.rows, 'Report scaricato · {n} riga', 'Report scaricato · {n} righe', { n: r.rows }))
  }
  const content = (
    <div className="space-y-3" data-testid="report-card">
      {!bare && <div className="flex items-center gap-2"><TableView size={20} className="text-primary" /><p className="font-medium">{t('Report in Excel')}</p></div>}
      <p className="text-body-medium text-on-surface-variant">{t('Scarica quello che hai mangiato in un periodo, con i totali per alimento.')}</p>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <TextField type="date" label={t('Dal')} value={from} max={todayIso()} onChange={(e) => setFrom(e.target.value)} />
        <TextField type="date" label={t('Al')} value={to} max={todayIso()} onChange={(e) => setTo(e.target.value)} error={invalid && t('La data iniziale deve precedere quella finale.')} />
      </div>
      <SelectField label={t('Persone nel report')} value={who} onChange={(e) => setWho(e.target.value)}>
        {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        {members.length > 1 && <option value="all">{t('Tutta la famiglia')}</option>}
      </SelectField>
      <CheckRow label={t('Includi anche i pasti previsti ma non segnati')} checked={unticked} onChange={setUnticked} />
      <button className="btn btn-filled state w-full" disabled={invalid} onClick={run}><TableView size={20} />{t('Scarica Excel')}</button>
    </div>
  )
  if (bare) return content
  return <div className="card card-filled mt-3 p-4">{content}</div>
}
