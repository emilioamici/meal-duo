import { useMemo, useState } from 'react'
import { FileSpreadsheet } from 'lucide-react'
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
      <div className="card mt-3 p-4 text-center" data-testid="history-empty">
        <p className="font-bold">{t('Nessun pasto segnato in questa settimana')}</p>
        <p className="mt-1 text-sm text-muted">{weekStart > currentWeekStart() ? t('Questa settimana non è ancora iniziata.') : t('Spunta i pasti da «Oggi» man mano che li mangi: compariranno qui.')}</p>
      </div>
    )
  }
  return (
    <div className="mt-3 space-y-3" data-testid="history-list">
      <p className="px-1 text-sm text-muted">{tp(meals.length, '{n} pasto mangiato', '{n} pasti mangiati', { n: meals.length })}</p>
      {days.map((date) => (
        <section key={date} className="card p-3">
          <h2 className="px-1 text-sm font-bold">{dayLong(meals.find((m) => m.date === date)!.day)} <span className="font-normal text-muted">· {longDate(date)}</span></h2>
          <ul className="mt-1 divide-y divide-line/60">
            {meals.filter((m) => m.date === date).map((m, i) => (
              <li key={i} className="px-1 py-2">
                <p className="font-semibold leading-tight">{m.mealName}{m.approx && <span className="ml-2 text-[11px] font-semibold text-muted">{t('ricostruito dal piano')}</span>}</p>
                <p className="text-sm text-muted">{m.items.length === 0 ? t('Nessun alimento') : m.items.map((it) => `${it.name} ${formatQuantity(it.quantity, it.unit)}`).join(' · ')}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {approx && <p className="px-1 text-xs text-muted">{t('I pasti segnati prima della versione 1.0.32 sono ricostruiti dal piano di allora: le quantità possono differire.')}</p>}
    </div>
  )
}

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** Report scaricabile in Excel (.xlsx) per un periodo da–a. */
export function ReportCard({ memberId }: { memberId: string }) {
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
  return (
    <div className="card mt-3 space-y-3 p-4" data-testid="report-card">
      <div className="flex items-center gap-2"><FileSpreadsheet size={20} className="text-brand" /><p className="font-bold">{t('Report in Excel')}</p></div>
      <p className="text-sm text-muted">{t('Scarica quello che hai mangiato in un periodo, con i totali per alimento.')}</p>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <label className="min-w-0 text-xs font-semibold text-muted">{t('Dal')}<input type="date" className="field mt-1" value={from} max={todayIso()} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="min-w-0 text-xs font-semibold text-muted">{t('Al')}<input type="date" className="field mt-1" value={to} max={todayIso()} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <select className="field" aria-label={t('Persone nel report')} value={who} onChange={(e) => setWho(e.target.value)}>
        {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        {members.length > 1 && <option value="all">{t('Tutta la famiglia')}</option>}
      </select>
      <label className="flex items-center justify-between gap-3 text-sm font-semibold">
        <span>{t('Includi anche i pasti previsti ma non segnati')}</span>
        <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--brand))]" checked={unticked} onChange={(e) => setUnticked(e.target.checked)} />
      </label>
      {invalid && <p className="text-xs text-danger">{t('La data iniziale deve precedere quella finale.')}</p>}
      <button className="glass-btn btn-primary w-full" disabled={invalid} onClick={run}><FileSpreadsheet size={16} />{t('Scarica Excel')}</button>
    </div>
  )
}
