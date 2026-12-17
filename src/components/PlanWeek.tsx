import { useState } from 'react'
import { MascotImg } from './Mascots'
import { ChevronLeft, ChevronRight, Copy } from 'lucide-react'
import { Segmented } from './ui'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { copyIntoWeek, setPlanEndDate, setPlanMode, startEmptyWeek } from '../services/dbOps'
import { plannedWeeks, planSettings, weekState } from '../services/planning'
import { currentWeekStart, longDate, shiftWeek, todayIso, weekLabel } from '../lib/weeks'
import { t } from '../i18n'

/** ‹ 23–29 nov › : la settimana guardata (condivisa da Oggi, Settimana, fogli e import). */
export function WeekNav() {
  const { weekStart, setWeekStart } = useUi()
  const here = weekStart === currentWeekStart()
  return (
    <div className="mt-3 flex items-center justify-between gap-2">
      <button className="rounded-full p-2 hover:bg-line/50 active:scale-90" aria-label={t('Settimana precedente')} onClick={() => setWeekStart(shiftWeek(weekStart, -1))}><ChevronLeft size={20} /></button>
      <button className="flex min-w-0 flex-col items-center leading-tight" onClick={() => setWeekStart(currentWeekStart())} disabled={here} aria-label={here ? t('Questa settimana') : t('Torna a questa settimana')}>
        <span className="text-base font-bold tabular-nums">{weekLabel(weekStart)}</span>
        <span className={`text-xs ${here ? 'text-muted' : 'font-semibold text-brand'}`}>{here ? t('Questa settimana') : t('Torna a questa settimana')}</span>
      </button>
      <button className="rounded-full p-2 hover:bg-line/50 active:scale-90" aria-label={t('Settimana successiva')} onClick={() => setWeekStart(shiftWeek(weekStart, 1))}><ChevronRight size={20} /></button>
    </div>
  )
}

/** Come vale il piano: ogni settimana (con una data di fine facoltativa) oppure una settimana alla volta. */
export function RecurrenceCard({ memberId, memberName }: { memberId: string; memberName: string }) {
  const { db, commit } = useStore()
  const { showToast } = useUi()
  const s = planSettings(db, memberId)
  const [ending, setEnding] = useState(!!s.endDate)
  return (
    <div className="card mt-3 space-y-3 p-4" data-testid="recurrence-card">
      <div>
        <p className="text-sm font-bold">{t('Come vale il piano di {name}', { name: memberName })}</p>
        <p className="mt-0.5 text-xs text-muted">{s.mode === 'recurring'
          ? t('Lo stesso piano si ripete ogni settimana, finché non lo cambi o arriva la data di fine.')
          : t('Ogni settimana ha il suo piano: lo inserisci a mano oppure lo copi da una settimana passata. Il piano ricorrente resta salvato.')}</p>
      </div>
      <Segmented value={s.mode} onChange={(m) => { commit((d) => setPlanMode(d, memberId, m)); showToast(m === 'recurring' ? t('Piano ricorrente: vale ogni settimana') : t('Piano settimana per settimana')) }}
        options={[{ id: 'recurring', label: t('Ogni settimana') }, { id: 'weekly', label: t('Una alla volta') }]} />
      {s.mode === 'recurring' && (
        <div className="space-y-2">
          <label className="flex items-center justify-between gap-3 text-sm font-semibold">
            <span>{t('Data di fine')}</span>
            <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--brand))]" checked={ending} aria-label={t('Imposta una data di fine')}
              onChange={(e) => { setEnding(e.target.checked); if (!e.target.checked) commit((d) => setPlanEndDate(d, memberId, null)) }} />
          </label>
          {ending && (
            <>
              <input type="date" className="field" aria-label={t('Ultimo giorno del piano')} value={s.endDate ?? ''} min={todayIso().slice(0, 4) + '-01-01'}
                onChange={(e) => commit((d) => setPlanEndDate(d, memberId, e.target.value || null))} />
              <p className="text-xs text-muted">{s.endDate ? t('Il piano vale fino al {date} compreso; dopo non ci sono pasti né spesa.', { date: longDate(s.endDate) }) : t('Scegli l\'ultimo giorno in cui il piano vale.')}</p>
            </>
          )}
        </div>
      )}
    </div>
  )
}

/** Settimana senza piano (modalità «una settimana alla volta»): si parte dal piano ricorrente, da una settimana passata o da zero. */
export function WeekSetup({ memberId, weekStart }: { memberId: string; weekStart: string }) {
  const { db, commit } = useStore()
  const { showToast } = useUi()
  const past = plannedWeeks(db, memberId).filter((w) => w !== weekStart)
  const nearest = past.find((w) => w < weekStart) ?? past[0]
  const [from, setFrom] = useState<string>('')
  const hasTemplate = !!db.plans[memberId] && !db.plans[memberId].deleted && db.plans[memberId].days.some((d) => d.meals.some((m) => m.items.length > 0))
  const copy = (src: 'template' | string) => { commit((d) => copyIntoWeek(d, memberId, src, weekStart)); showToast(t('Settimana creata')) }
  if (weekState(db, memberId, weekStart) !== 'no-week-plan') return null
  return (
    <div className="card mt-3 space-y-2 p-4 text-center" data-testid="week-setup">
      <MascotImg kind="zenitsu-calendar" className="mx-auto h-24 w-auto" />
      <p className="font-bold">{t('Nessun piano per questa settimana')}</p>
      <p className="text-sm text-muted">{t('Il piano si inserisce settimana per settimana: copialo da un\'altra settimana o parti da zero.')}</p>
      {nearest && <button className="btn btn-primary w-full" onClick={() => copy(nearest)}><Copy size={16} />{t('Copia dalla settimana del {label}', { label: weekLabel(nearest) })}</button>}
      {past.length > 1 && (
        <select className="field" aria-label={t('Copia da un\'altra settimana')} value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value) copy(e.target.value) }}>
          <option value="">{t('Copia da un\'altra settimana…')}</option>
          {past.map((w) => <option key={w} value={w}>{weekLabel(w)}</option>)}
        </select>
      )}
      {hasTemplate && <button className="btn w-full" onClick={() => copy('template')}>{t('Copia dal piano ricorrente')}</button>}
      <button className="py-1 text-sm font-semibold text-brand" onClick={() => { commit((d) => startEmptyWeek(d, memberId, weekStart)); showToast(t('Settimana creata')) }}>{t('Parti da zero')}</button>
    </div>
  )
}

/** Avviso quando l'intera settimana è dopo la data di fine del piano ricorrente. */
export function EndedNotice({ memberId }: { memberId: string }) {
  const { db } = useStore()
  const { endDate } = planSettings(db, memberId)
  return (
    <div className="card mt-3 space-y-1 p-4 text-center" data-testid="plan-ended">
      <p className="font-bold">{t('Il piano è terminato')}</p>
      <p className="text-sm text-muted">{endDate ? t('Il piano ricorrente valeva fino al {date}. Puoi cambiare o togliere la data di fine dalla scheda Settimana.', { date: longDate(endDate) }) : ''}</p>
    </div>
  )
}
