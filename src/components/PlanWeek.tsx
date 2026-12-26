import { useState } from 'react'
import { MascotImg } from './Mascots'
import { ChevronLeft, ChevronRight, ContentCopy } from './icons'
import { CheckRow, Segmented, SelectField, TextField } from './ui'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { copyIntoWeek, setPlanEndDate, setPlanMode, startEmptyWeek } from '../services/dbOps'
import { plannedWeeks, planSettings, weekState } from '../services/planning'
import { currentWeekStart, longDate, shiftWeek, todayIso, weekLabel } from '../lib/weeks'
import { t } from '../i18n'

/** Titolo grande della schermata Oggi, come il mese nelle Transazioni di Money Duo: la settimana guardata e, a destra, ‹ ›. */
export function WeekTitle() {
  const { weekStart, setWeekStart } = useUi()
  const here = weekStart === currentWeekStart()
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <h1 className="truncate text-headline-medium font-medium tabular-nums">{weekLabel(weekStart)}</h1>
        {here ? <p className="text-body-small text-on-surface-variant">{t('Questa settimana')}</p>
          : <button type="button" className="state -mx-2 -my-1.5 min-h-[32px] rounded-sm px-2 text-label-medium text-primary" onClick={() => setWeekStart(currentWeekStart())}>{t('Torna a questa settimana')}</button>}
      </div>
      <div className="flex shrink-0 gap-1">
        <button className="icon-btn state" aria-label={t('Settimana precedente')} onClick={() => setWeekStart(shiftWeek(weekStart, -1))}><ChevronLeft /></button>
        <button className="icon-btn state" aria-label={t('Settimana successiva')} onClick={() => setWeekStart(shiftWeek(weekStart, 1))}><ChevronRight /></button>
      </div>
    </div>
  )
}

/** ‹ 23–29 nov › : la settimana guardata (condivisa da Oggi, Settimana, fogli e import). */
export function WeekNav() {
  const { weekStart, setWeekStart } = useUi()
  const here = weekStart === currentWeekStart()
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <button className="icon-btn state" aria-label={t('Settimana precedente')} onClick={() => setWeekStart(shiftWeek(weekStart, -1))}><ChevronLeft /></button>
      <button className="state flex min-w-0 flex-col items-center rounded-sm px-4 py-1" onClick={() => setWeekStart(currentWeekStart())} disabled={here} aria-label={here ? t('Questa settimana') : t('Torna a questa settimana')}>
        <span className="text-title-large tabular-nums">{weekLabel(weekStart)}</span>
        <span className={`text-body-small ${here ? 'text-on-surface-variant' : 'font-medium text-primary'}`}>{here ? t('Questa settimana') : t('Torna a questa settimana')}</span>
      </button>
      <button className="icon-btn state" aria-label={t('Settimana successiva')} onClick={() => setWeekStart(shiftWeek(weekStart, 1))}><ChevronRight /></button>
    </div>
  )
}

/** Come vale il piano: ogni settimana (con una data di fine facoltativa) oppure una settimana alla volta. */
export function RecurrenceCard({ memberId, memberName, bare = false }: { memberId: string; memberName: string; bare?: boolean }) {
  const { db, commit } = useStore()
  const { showToast } = useUi()
  const s = planSettings(db, memberId)
  const [ending, setEnding] = useState(!!s.endDate)
  const body = (
    <div className="space-y-3" data-testid="recurrence-card">
      <div>
        <p className="text-title-medium">{t('Come vale il piano di {name}', { name: memberName })}</p>
        <p className="mt-0.5 text-body-medium text-on-surface-variant">{s.mode === 'recurring'
          ? t('Lo stesso piano si ripete ogni settimana, finché non lo cambi o arriva la data di fine.')
          : t('Ogni settimana ha il suo piano: lo inserisci a mano oppure lo copi da una settimana passata. Il piano ricorrente resta salvato.')}</p>
      </div>
      <Segmented value={s.mode} onChange={(m) => { commit((d) => setPlanMode(d, memberId, m)); showToast(m === 'recurring' ? t('Piano ricorrente: vale ogni settimana') : t('Piano settimana per settimana')) }}
        options={[{ id: 'recurring', label: t('Ogni settimana') }, { id: 'weekly', label: t('Una alla volta') }]} />
      {s.mode === 'recurring' && (
        <div className="space-y-2">
          <CheckRow label={t('Data di fine')} aria-label={t('Imposta una data di fine')} checked={ending}
            onChange={(on) => { setEnding(on); if (!on) commit((d) => setPlanEndDate(d, memberId, null)) }} />
          {ending && (
            <>
              <TextField type="date" label={t('Ultimo giorno del piano')} value={s.endDate ?? ''} min={todayIso().slice(0, 4) + '-01-01'}
                onChange={(e) => commit((d) => setPlanEndDate(d, memberId, e.target.value || null))} />
              <p className="text-body-small text-on-surface-variant">{s.endDate ? t('Il piano vale fino al {date} compreso; dopo non ci sono pasti né spesa.', { date: longDate(s.endDate) }) : t('Scegli l\'ultimo giorno in cui il piano vale.')}</p>
            </>
          )}
        </div>
      )}
    </div>
  )
  if (bare) return body
  return <div className="card card-filled mt-3 p-4">{body}</div>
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
    <div className="card card-outlined mt-3 space-y-3 p-6 text-center" data-testid="week-setup">
      <MascotImg kind="zenitsu-calendar" className="mx-auto h-24 w-auto" />
      <p className="font-medium">{t('Nessun piano per questa settimana')}</p>
      <p className="text-body-medium text-on-surface-variant">{t('Il piano si inserisce settimana per settimana: copialo da un\'altra settimana o parti da zero.')}</p>
      {nearest && <button className="btn btn-filled state w-full" onClick={() => copy(nearest)}><ContentCopy size={20} />{t('Copia dalla settimana del {label}', { label: weekLabel(nearest) })}</button>}
      {past.length > 1 && (
        <SelectField label={t('Copia da un\'altra settimana')} value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value) copy(e.target.value) }}>
          <option value="">{t('Copia da un\'altra settimana…')}</option>
          {past.map((w) => <option key={w} value={w}>{weekLabel(w)}</option>)}
        </SelectField>
      )}
      {hasTemplate && <button className="btn btn-tonal state w-full" onClick={() => copy('template')}>{t('Copia dal piano ricorrente')}</button>}
      <button className="btn btn-text state" onClick={() => { commit((d) => startEmptyWeek(d, memberId, weekStart)); showToast(t('Settimana creata')) }}>{t('Parti da zero')}</button>
    </div>
  )
}

/** Avviso quando l'intera settimana è dopo la data di fine del piano ricorrente. */
export function EndedNotice({ memberId }: { memberId: string }) {
  const { db } = useStore()
  const { endDate } = planSettings(db, memberId)
  return (
    <div className="card card-outlined mt-3 space-y-1 p-6 text-center" data-testid="plan-ended">
      <p className="font-medium">{t('Il piano è terminato')}</p>
      <p className="text-body-medium text-on-surface-variant">{endDate ? t('Il piano ricorrente valeva fino al {date}. Puoi cambiare o togliere la data di fine dalla scheda Settimana.', { date: longDate(endDate) }) : ''}</p>
    </div>
  )
}
