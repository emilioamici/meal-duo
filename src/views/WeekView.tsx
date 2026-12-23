import { useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronRight, ContentCopy, TableView } from '../components/icons'
import { PageHeader, Segmented } from '../components/ui'
import { HeaderActions } from '../components/Chrome'
import { MascotPeek } from '../components/Mascots'
import { MemberPills } from '../components/MemberPills'
import { CopyDaySheet } from '../components/Sheets'
import { PlanJsonCard } from '../components/PlanJsonCard'
import { HistoryPanel, ReportCard } from '../components/History'
import { RecurrenceCard, WeekNav, WeekSetup, EndedNotice } from '../components/PlanWeek'
import { afterEnd, dayPlan, weekState } from '../services/planning'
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
  const { db, members } = useStore()
  const { setDay, setTab, setMemberId, weekStart } = useUi()
  const member = useActiveMember()
  const state = weekState(db, member.id, weekStart)
  const today = weekStart === currentWeekStart() ? todayIndex() : -1
  const [view, setView] = useState<'plan' | 'history'>('plan')
  const [copyFrom, setCopyFrom] = useState<DayIndex | null>(null)

  return (
    <>
      <PageHeader title={t('Settimana')} subtitle={t('Piano di {name}', { name: member.name })} right={<HeaderActions />} />
      <MemberPills members={members} value={member.id} onChange={setMemberId} />
      <div className="mt-3"><Segmented value={view} onChange={setView} options={[{ id: 'plan', label: t('Piano') }, { id: 'history', label: t('Storico') }]} /></div>
      <WeekNav />

      {view === 'history' ? (
        <>
          <ReportCard memberId={member.id} />
          <HistoryPanel memberId={member.id} weekStart={weekStart} />
        </>
      ) : (
      <>
      <button className="btn btn-outlined state mt-3 w-full md:w-auto" data-testid="open-report" onClick={() => setView('history')}><TableView size={20} />{t('Cosa ho mangiato · report Excel')}</button>
      <RecurrenceCard memberId={member.id} memberName={member.name} />
      {state === 'no-week-plan' && <WeekSetup memberId={member.id} weekStart={weekStart} />}
      {state === 'ended' && <EndedNotice memberId={member.id} />}

      {state === 'ok' && <div className="mt-3">
        <MascotPeek kind="zenitsu" side="left">
          <div className="card card-elevated overflow-hidden py-2 lg:grid lg:grid-cols-2">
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

      <PlanJsonCard />
      </>
      )}

      {copyFrom !== null && <CopyDaySheet open onClose={() => setCopyFrom(null)} memberId={member.id} from={copyFrom} />}
    </>
  )
}
