import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Plus } from 'lucide-react'
import { PageHeader, EmptyCard } from '../components/ui'
import { Fab, HeaderActions } from '../components/Chrome'
import { MascotImg, MascotPeek, type Mascot } from '../components/Mascots'
import { MealIcon } from '../components/FoodIcon'
import { ListRow } from '../components/ListRow'
import { MemberPills } from '../components/MemberPills'
import { ItemSheet, MealSheet } from '../components/Sheets'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { useActiveMember } from '../state/hooks'
import { DAY_INDEXES, type MealItem } from '../types'
import { foodById, removeItem, setMealDone } from '../services/dbOps'
import { mealKey } from '../services/pantry'
import { afterEnd, dayPlan, weekState } from '../services/planning'
import { EndedNotice, WeekNav, WeekSetup } from '../components/PlanWeek'
import { SupplementsToday } from '../components/Supplements'
import { currentWeekStart, dateOfDay, longDate, todayIso } from '../lib/weeks'
import { dayTotals } from '../services/shoppingListEngine'
import { formatQuantity } from '../lib/units'
import { todayIndex } from '../lib/ids'
import { t, dayLong, dayShort, locale, tp } from '../i18n'

/** Giorno senza pasti: un gattino diverso a ogni giorno. */
const EMPTY_DAY: Mascot[] = ['zenitsu-pizza', 'mochi-chef', 'zenitsu-fish', 'mochi-rice', 'mochi-milk', 'pair-cooking', 'mochi-list']

export function TodayView() {
  const { db, members, commit } = useStore()
  const { day, setDay, setMemberId, showToast, celebrate, weekStart } = useUi()
  const member = useActiveMember()
  const plan = dayPlan(db, member.id, weekStart, day)
  const state = weekState(db, member.id, weekStart) === 'ok' && afterEnd(db, member.id, weekStart, day) ? 'ended' : weekState(db, member.id, weekStart)
  const meals = plan?.meals ?? []
  const totals = dayTotals(plan)
  const thisWeek = weekStart === currentWeekStart()
  const today = thisWeek ? todayIndex() : -1
  const dateIso = dateOfDay(weekStart, day)
  const future = dateIso > todayIso()

  const [itemSheet, setItemSheet] = useState<{ mealId?: string; item?: MealItem } | null>(null)
  const [mealSheet, setMealSheet] = useState<{ meal?: { id: string; name: string } } | null>(null)

  const date = new Date()
  const isDone = (mealId: string) => !!db.pantry.meals[mealKey(member.id, dateIso, mealId)]?.done
  const doneCount = meals.filter((m) => isDone(m.id)).length
  const toggleMeal = (e: React.MouseEvent, mealId: string, name: string) => {
    const done = !isDone(mealId)
    commit((d) => setMealDone(d, member.id, day, mealId, done, weekStart))
    if (!done) return showToast(t('«{name}» riaperto: la dispensa è stata ripristinata', { name }))
    const missing = setMealDone(db, member.id, day, mealId, true, weekStart).pantry.meals[mealKey(member.id, dateIso, mealId)]?.missing ?? 0
    showToast(missing > 0 ? tp(missing, '«{name}» completato · {n} alimento non era in dispensa', '«{name}» completato · {n} alimenti non erano in dispensa', { name, n: missing }) : t('«{name}» completato: dispensa aggiornata', { name }))
    if (doneCount + 1 === meals.length) celebrate(e.clientX, e.clientY, t('Giornata completata!'))
  }
  const subtitle = day === today
    ? date.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })
    : thisWeek ? t('{day} · piano di {name}', { day: dayLong(day), name: member.name }) : `${longDate(dateIso)} · ${member.name}`

  return (
    <>
      <PageHeader title={day === today ? t('Oggi') : dayLong(day)} subtitle={subtitle} right={<HeaderActions />} />

      <MemberPills members={members} value={member.id} onChange={setMemberId} />
      <WeekNav />

      <div className="mt-3 grid grid-cols-7 gap-1.5 pt-3" role="tablist" aria-label={t('Giorno della settimana')}>
        {DAY_INDEXES.map((d) => (
          <div key={d} className="relative">
            {/* il gattino fa capolino da dietro il giorno selezionato (niente puntino) */}
            {day === d && <MascotImg kind={d % 2 ? 'zenitsu-peek' : 'mochi-peek'} className="absolute bottom-[calc(100%-3px)] left-1/2 z-10 h-6 w-auto -translate-x-1/2" />}
            <button role="tab" aria-selected={day === d} onClick={() => setDay(d)} aria-label={d === today ? `${dayShort(d)} (${t('oggi')})` : undefined}
              className={`chip relative w-full justify-center !px-0 ${day === d ? 'chip-active !bg-brand !text-onbrand' : d === today ? '!font-bold text-brand' : ''}`}>
              {dayShort(d)}
            </button>
          </div>
        ))}
      </div>

      {state === 'no-week-plan' && <WeekSetup memberId={member.id} weekStart={weekStart} />}
      {state === 'ended' && <EndedNotice memberId={member.id} />}

      {state === 'ok' && <div className="mt-2">
        <MascotPeek kind="mochi" side="right">
          <div className="card grid grid-cols-3 divide-x divide-line/70 py-3 text-center">
            <div><p className="text-[12px] font-medium text-muted">{t('Alimenti')}</p><p className="text-xl font-semibold tabular-nums">{totals.foods}</p></div>
            <div><p className="text-[12px] font-medium text-muted">{t('Pasti')}</p><p className="text-xl font-semibold tabular-nums">{doneCount}/{meals.length}</p></div>
            <div><p className="text-[12px] font-medium text-muted">{t('Peso')}</p><p className="text-xl font-semibold tabular-nums">{totals.grams > 0 ? formatQuantity(totals.grams, 'g') : '—'}</p></div>
          </div>
        </MascotPeek>
      </div>}

      <div className="mt-3"><SupplementsToday memberId={member.id} date={dateIso} /></div>

      {state === 'ok' && <div className="mt-3 space-y-3 md:grid md:grid-cols-2 md:items-start md:gap-3 md:space-y-0 xl:grid-cols-3">
        <AnimatePresence initial={false}>
          {meals.map((meal, i) => (
            <motion.section key={meal.id} layout className="card overflow-hidden"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.04 } }}
              exit={{ opacity: 0, x: 90, scale: 0.92 }} transition={{ type: 'spring', stiffness: 400, damping: 34 }}>
              <header className="flex items-center gap-2 border-b border-line/60 px-4 py-2.5 text-[13px] font-medium text-muted">
                <button className="flex min-w-0 flex-1 items-center gap-1.5 text-left" aria-label={t('Modifica pasto {name}', { name: meal.name })} onClick={() => setMealSheet({ meal })}>
                  <MealIcon name={meal.name} size={18} className="shrink-0 text-brand" />
                  <span className={`truncate text-base font-semibold text-ink ${isDone(meal.id) ? 'line-through' : ''}`}>{meal.name}</span>
                  <span className="shrink-0">· {meal.items.length === 0 ? t('Nessun alimento') : tp(meal.items.length, '{n} alimento', '{n} alimenti', { n: meal.items.length })}</span>
                </button>
                <motion.button whileTap={{ scale: 0.82 }} role="checkbox" aria-checked={isDone(meal.id)} disabled={future || (meal.items.length === 0 && !isDone(meal.id))}
                  aria-label={t(isDone(meal.id) ? '{name}: completato' : '{name}: da completare', { name: meal.name })} onClick={(e) => toggleMeal(e, meal.id, meal.name)}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition disabled:opacity-40 ${isDone(meal.id) ? 'bg-brand text-onbrand' : 'bg-brand/15 text-brand'}`}>
                  <Check size={18} strokeWidth={3} className={isDone(meal.id) ? '' : 'opacity-60'} />
                </motion.button>
              </header>
              <ul className="divide-y divide-line/50">
                <AnimatePresence initial={false}>
                  {meal.items.map((it) => {
                    const name = foodById(db, it.foodId)?.name ?? '—'
                    return (
                      <motion.li key={it.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 90 }} transition={{ type: 'spring', stiffness: 400, damping: 34 }}>
                        <ListRow label={t('Rimuovi {name}', { name })} onDelete={() => commit((d) => removeItem(d, member.id, day, it.id, weekStart))}>
                          <button className={`flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-line/30 active:bg-line/50 ${isDone(meal.id) ? 'opacity-60' : ''}`} onClick={() => setItemSheet({ mealId: meal.id, item: it })}>
                            <span className="min-w-0 flex-1"><span className="block truncate text-base">{name}</span></span>
                            <span className="shrink-0 text-base tabular-nums text-muted">{formatQuantity(it.quantity, it.unit)}</span>
                          </button>
                        </ListRow>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
                <li>
                  <button className="flex min-h-[44px] w-full items-center gap-2 px-4 py-2.5 text-base text-brand hover:bg-line/30 active:bg-line/50" aria-label={t('Aggiungi alimento a {name}', { name: meal.name })} onClick={() => setItemSheet({ mealId: meal.id })}><Plus size={20} strokeWidth={2.2} />{t('Aggiungi alimento')}</button>
                </li>
              </ul>
            </motion.section>
          ))}
        </AnimatePresence>

        {meals.length === 0 && (
          <div className="md:col-span-2 xl:col-span-3"><EmptyCard mascot={<MascotImg kind={EMPTY_DAY[day % EMPTY_DAY.length]} className="mx-auto h-28 w-auto" />} title={t('Nessun pasto per questo giorno')} text={t('Aggiungi un pasto per iniziare a pianificare.')} /></div>
        )}

        <button className="min-h-[44px] py-2 text-base font-medium text-brand md:col-span-2 xl:col-span-3" onClick={() => setMealSheet({})}>+ {t('Aggiungi pasto')}</button>
      </div>}

      {state === 'ok' && <Fab label={t('Aggiungi alimento')} onClick={() => setItemSheet({ mealId: meals[0]?.id })} />}

      <ItemSheet open={!!itemSheet} onClose={() => setItemSheet(null)} memberId={member.id} day={day} mealId={itemSheet?.mealId} item={itemSheet?.item} />
      <MealSheet open={!!mealSheet} onClose={() => setMealSheet(null)} memberId={member.id} day={day} meal={mealSheet?.meal} />
    </>
  )
}
