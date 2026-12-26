import { useMemo, useState } from 'react'
import { TableView } from './icons'
import { CheckRow, Segmented, SelectField, TextField } from './ui'
import { SupplementIconView } from './Supplements'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { historyBetween, supplementHistoryBetween } from '../services/history'
import { buildReport, type ReportScope } from '../services/report'
import { downloadBytes } from '../lib/files'
import { formatQuantity } from '../lib/units'
import { addDays, currentWeekStart, longDate, todayIso } from '../lib/weeks'
import { dayIndexOf } from '../lib/weeks'
import { dayLong, locale, t, tp } from '../i18n'

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })

/** Cosa è stato mangiato e preso (pasti + integratori) nella settimana guardata, giorno per giorno. */
export function HistoryPanel({ memberId, weekStart }: { memberId: string; weekStart: string }) {
  const { db } = useStore()
  const meals = useMemo(() => historyBetween(db, { from: weekStart, to: addDays(weekStart, 6), memberIds: [memberId] }), [db, memberId, weekStart])
  const supps = useMemo(() => supplementHistoryBetween(db, { from: weekStart, to: addDays(weekStart, 6), memberIds: [memberId] }), [db, memberId, weekStart])
  const days = useMemo(() => [...new Set([...meals.map((m) => m.date), ...supps.map((s) => s.date)])].sort(), [meals, supps])
  const approx = meals.some((m) => m.approx)
  if (days.length === 0) {
    return (
      <div className="card card-outlined mt-3 p-6 text-center" data-testid="history-empty">
        <p className="font-medium">{t('Nessun pasto segnato in questa settimana')}</p>
        <p className="mt-1 text-body-medium text-on-surface-variant">{weekStart > currentWeekStart() ? t('Questa settimana non è ancora iniziata.') : t('Spunta i pasti e gli integratori da «Oggi» man mano che li prendi: compariranno qui.')}</p>
      </div>
    )
  }
  const summary = [
    meals.length > 0 ? tp(meals.length, '{n} pasto mangiato', '{n} pasti mangiati', { n: meals.length }) : null,
    supps.length > 0 ? tp(supps.length, '{n} integratore preso', '{n} integratori presi', { n: supps.length }) : null,
  ].filter(Boolean).join(' · ')

  return (
    <div className="mt-3 space-y-3" data-testid="history-list">
      <p className="px-1 text-body-medium text-on-surface-variant">{summary}</p>
      {days.map((date) => {
        const dayMeals = meals.filter((m) => m.date === date)
        const daySupps = supps.filter((s) => s.date === date)
        return (
          <section key={date} className="card card-filled p-4">
            <h2 className="px-1 text-title-small">{dayLong(dayIndexOf(date))} <span className="font-normal text-on-surface-variant">· {longDate(date)}</span></h2>
            <ul className="mt-1 divide-y divide-outline-variant">
              {dayMeals.map((m, i) => (
                <li key={`m-${i}`} className="px-1 py-2">
                  <p className="font-medium">{m.mealName}{m.approx && <span className="ml-2 text-label-small text-on-surface-variant">{t('ricostruito dal piano')}</span>}</p>
                  <p className="text-body-medium text-on-surface-variant">{m.items.length === 0 ? t('Nessun alimento') : m.items.map((it) => `${it.name} ${formatQuantity(it.quantity, it.unit)}`).join(' · ')}</p>
                </li>
              ))}
              {daySupps.map((s, i) => {
                const icon = db.supplements?.[s.supplementId]?.icon
                return (
                  <li key={`s-${i}`} className="flex items-center gap-3 px-1 py-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
                      <SupplementIconView icon={icon} size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {s.name}
                        {s.extra && <span className="ml-2 text-label-small text-on-surface-variant">{t('dose in più')}</span>}
                      </span>
                      <span className="block truncate text-body-small text-on-surface-variant">
                        {[s.dose, s.takenAt ? t('preso alle {time}', { time: hhmm(s.takenAt) }) : null].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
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
  const [scope, setScope] = useState<ReportScope>('both')
  const [unticked, setUnticked] = useState(false)
  const invalid = !from || !to || from > to
  const run = () => {
    const r = buildReport(db, { from, to, memberIds: who === 'all' ? undefined : [who], includeUnticked: unticked, scope })
    downloadBytes(r.filename, r.bytes, XLSX_MIME)
    showToast(r.rows === 0 ? t('Report scaricato: nessun pasto nel periodo') : tp(r.rows, 'Report scaricato · {n} riga', 'Report scaricato · {n} righe', { n: r.rows }))
  }
  const content = (
    <div className="space-y-3" data-testid="report-card">
      {!bare && <div className="flex items-center gap-2"><TableView size={20} className="text-primary" /><p className="font-medium">{t('Report in Excel')}</p></div>}
      <p className="text-body-medium text-on-surface-variant">{t('Scarica quello che hai mangiato e gli integratori presi in un periodo.')}</p>
      <Segmented value={scope} onChange={setScope} label={t('Cosa esportare')} options={[
        { id: 'both', label: t('Entrambi') },
        { id: 'meals', label: t('Solo pasti') },
        { id: 'supplements', label: t('Solo integratori') },
      ]} />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <TextField type="date" label={t('Dal')} value={from} max={todayIso()} onChange={(e) => setFrom(e.target.value)} />
        <TextField type="date" label={t('Al')} value={to} max={todayIso()} onChange={(e) => setTo(e.target.value)} error={invalid && t('La data iniziale deve precedere quella finale.')} />
      </div>
      <SelectField label={t('Persone nel report')} value={who} onChange={(e) => setWho(e.target.value)}>
        {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        {members.length > 1 && <option value="all">{t('Tutta la famiglia')}</option>}
      </SelectField>
      <CheckRow label={t('Includi anche quelli previsti ma non segnati')} checked={unticked} onChange={setUnticked} />
      <button className="btn btn-filled state w-full" disabled={invalid} onClick={run}><TableView size={20} />{t('Scarica Excel')}</button>
    </div>
  )
  if (bare) return content
  return <div className="card card-filled mt-3 p-4">{content}</div>
}
