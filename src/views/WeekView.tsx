import { useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronRight, ContentCopy, DataObject, DeleteSweep, MoreVert, Tune } from '../components/icons'
import { CheckRow, ConfirmButton, PageHeader, Sheet } from '../components/ui'
import { HeaderActions } from '../components/Chrome'
import { MascotPeek } from '../components/Mascots'
import { MemberPills } from '../components/MemberPills'
import { CopyDaySheet } from '../components/Sheets'
import { PlanJsonCard } from '../components/PlanJsonCard'
import { RecurrenceCard, WeekNav, WeekSetup, EndedNotice } from '../components/PlanWeek'
import { afterEnd, dayPlan, hasOverride, planSettings, weekState } from '../services/planning'
import { clearWeekPlan, removeOverride } from '../services/dbOps'
import { currentWeekStart } from '../lib/weeks'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { useActiveMember } from '../state/hooks'
import { DAY_INDEXES, type DayIndex } from '../types'
import { dayTotals } from '../services/shoppingListEngine'
import { formatQuantity } from '../lib/units'
import { todayIndex } from '../lib/ids'
import { t, dayLong, dayShort } from '../i18n'

export function WeekView() {
  const { db, members, commit } = useStore()
  const { setDay, setTab, setMemberId, weekStart, showToast } = useUi()
  const member = useActiveMember()
  const state = weekState(db, member.id, weekStart)
  const today = weekStart === currentWeekStart() ? todayIndex() : -1
  const [copyFrom, setCopyFrom] = useState<DayIndex | null>(null)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [jsonOpen, setJsonOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [clearFuture, setClearFuture] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const recurring = planSettings(db, member.id).mode === 'recurring'

  const override = hasOverride(db, member.id, weekStart)

  const doClear = () => {
    commit((d) => clearWeekPlan(d, member.id, weekStart, clearFuture))
    showToast(clearFuture ? t('Piano della settimana e delle successive svuotato') : t('Piano della settimana svuotato'))
    setClearOpen(false)
    setClearFuture(false)
  }

  return (
    <>
      <PageHeader title={t('Piano')} right={
        <>
          <button type="button" className="icon-btn state hidden md:inline-flex" aria-label={t('Piano in JSON')} title={t('Piano in JSON')} onClick={() => setJsonOpen(true)}><DataObject /></button>
          <button type="button" className="icon-btn state hidden md:inline-flex" aria-label={t('Svuota piano')} title={t('Svuota piano')} onClick={() => { setClearFuture(false); setClearOpen(true) }}><DeleteSweep /></button>
          <button type="button" className="icon-btn state md:hidden" aria-label={t('Azioni piano')} title={t('Azioni piano')} onClick={() => setActionsOpen(true)}><MoreVert /></button>
          <HeaderActions />
        </>
      } />
      <WeekNav />
      <MemberPills members={members} value={member.id} onChange={setMemberId} />

      <button type="button" className="btn btn-outlined state mt-3 w-full justify-between px-4 md:w-auto" data-testid="plan-settings-btn" onClick={() => setSettingsOpen(true)}>
        <span className="flex items-center gap-2"><Tune size={20} className="text-primary" /><span>{t('Impostazioni del piano')}</span></span>
        <span className="flex items-center gap-1 text-body-small text-on-surface-variant">
          {recurring ? t('Ogni settimana') : t('Una alla volta')}
          <ChevronRight size={18} />
        </span>
      </button>

      {state === 'no-week-plan' && <WeekSetup memberId={member.id} weekStart={weekStart} />}
      {state === 'ended' && <EndedNotice memberId={member.id} />}

      {override && (
        <div className="box mt-3 space-y-2" data-testid="week-override">
          <p className="text-title-small">{t('Questa settimana ha un piano suo')}</p>
          <p className="text-body-small text-on-surface-variant">{t('È stato importato solo per queste date: le modifiche che fai qui non toccano il piano ricorrente.')}</p>
          <ConfirmButton className="btn btn-tonal" label={t('Torna al piano ricorrente')} title={t('Tornare al piano ricorrente?')} text={t('Il piano di questa settimana verrà tolto e varrà di nuovo quello ricorrente.')}
            onConfirm={() => { commit((d) => removeOverride(d, member.id, weekStart)); showToast(t('Piano ricorrente ripristinato')) }} />
        </div>
      )}

      {state === 'ok' && <div className="mt-3">
        <MascotPeek kind="zenitsu" side="left">
          <div className="card card-filled overflow-hidden py-2 lg:grid lg:grid-cols-2">
            {DAY_INDEXES.map((d, i) => {
              const day = dayPlan(db, member.id, weekStart, d)
              const ended = afterEnd(db, member.id, weekStart, d)
              const tot = dayTotals(day)
              const meals = (day?.meals ?? []).filter((m) => m.items.length > 0).length
              return (
                <motion.div key={d} className={`flex items-center gap-1 pr-2 ${ended ? 'opacity-50' : ''}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                  <button className="state flex min-h-[72px] min-w-0 flex-1 items-center gap-4 rounded-md px-4 py-2 text-left" onClick={() => { setDay(d); setTab('today') }}>
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-label-medium ${d === today ? 'bg-primary text-on-primary' : 'bg-secondary-container text-on-secondary-container'}`}>
                      {dayShort(d)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-body-large">{dayLong(d)}{d === today && <span className="ml-2 rounded-full bg-primary-container px-2 py-0.5 text-label-small text-on-primary-container">{t('oggi')}</span>}</span>
                      <span className="block truncate text-body-medium text-on-surface-variant">
                        {ended ? t('Dopo la data di fine') : tot.foods === 0 ? t('Giorno vuoto') : t('{meals} pasti · {foods} alimenti', { meals, foods: tot.foods }) + (tot.grams ? ` · ${formatQuantity(tot.grams, 'g')}` : '')}
                      </span>
                    </span>
                    <ChevronRight size={20} className="shrink-0 text-on-surface-variant" />
                  </button>
                  <button className="icon-btn state" aria-label={t('Copia {day} su altri giorni', { day: dayLong(d) })} onClick={() => setCopyFrom(d)}><ContentCopy size={20} /></button>
                </motion.div>
              )
            })}
          </div>
        </MascotPeek>
      </div>}

      {copyFrom !== null && <CopyDaySheet open onClose={() => setCopyFrom(null)} memberId={member.id} from={copyFrom} />}

      <Sheet open={settingsOpen} onClose={() => setSettingsOpen(false)} title={t('Impostazioni del piano')}>
        <RecurrenceCard bare memberId={member.id} memberName={member.name} />
      </Sheet>

      <Sheet open={actionsOpen} onClose={() => setActionsOpen(false)} title={t('Azioni piano')}>
        <div className="space-y-2">
          <button type="button" className="box state flex w-full items-center gap-3 text-left" onClick={() => { setActionsOpen(false); setJsonOpen(true) }}>
            <DataObject size={22} className="shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block text-title-small">{t('Piano in JSON')}</span>
              <span className="block text-body-small text-on-surface-variant">{t('Importa ed esporta il piano settimanale')}</span>
            </span>
          </button>
          <button type="button" className="box state flex w-full items-center gap-3 text-left" onClick={() => { setActionsOpen(false); setClearFuture(false); setClearOpen(true) }}>
            <DeleteSweep size={22} className="shrink-0 text-error" />
            <span className="min-w-0 flex-1">
              <span className="block text-title-small text-error">{t('Svuota piano')}</span>
              <span className="block text-body-small text-on-surface-variant">{t('Rimuovi gli alimenti dalla settimana')}</span>
            </span>
          </button>
        </div>
      </Sheet>

      <Sheet open={jsonOpen} onClose={() => setJsonOpen(false)} title={t('Piano in JSON')}>
        <PlanJsonCard bare />
      </Sheet>

      <Sheet open={clearOpen} onClose={() => setClearOpen(false)} title={t('Svuotare il piano?')}
        footer={<button type="button" className="btn btn-danger state w-full" onClick={doClear}>{t('Svuota piano')}</button>}>
        <p className="text-body-medium text-on-surface-variant">
          {recurring && (!override || clearFuture)
            ? t('Verranno rimossi tutti gli alimenti dai pasti del piano ricorrente di {name}.', { name: member.name })
            : t('Verranno rimossi tutti gli alimenti dai pasti di questa settimana per {name}.', { name: member.name })}
        </p>
        <div className="mt-3">
          <CheckRow checked={clearFuture} onChange={setClearFuture} label={
            <>
              <span className="block font-medium">{t('Svuota anche tutte le settimane successive')}</span>
              <span className="block text-body-small text-on-surface-variant">{t('Pulisce eventuali piani già impostati per le settimane future.')}</span>
            </>
          } />
        </div>
      </Sheet>
    </>
  )
}
