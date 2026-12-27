import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Add, Check, Close, Group, Pill, Restaurant } from '../components/icons'
import { Avatar, Chip, PageHeader, EmptyCard, LinearProgress, Stats } from '../components/ui'
import { Fab, HeaderActions } from '../components/Chrome'
import { MascotImg, MascotPeek, type Mascot } from '../components/Mascots'
import { MealIcon } from '../components/FoodIcon'
import { ListRow } from '../components/ListRow'
import { MemberPills } from '../components/MemberPills'
import { ItemSheet, MealSheet } from '../components/Sheets'
import { SPATIAL, SPATIAL_FAST } from '../lib/motion'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { useOverlay } from '../state/overlay'
import { useActiveMember } from '../state/hooks'
import { DAY_INDEXES, type MealItem } from '../types'
import { foodById, removeItem, setMealDone, startEmptyWeek } from '../services/dbOps'
import { mealKey } from '../services/pantry'
import { afterEnd, buildSharedDayMeals, dayPlan, weekState } from '../services/planning'
import { EndedNotice, WeekTitle, WeekSetup } from '../components/PlanWeek'
import { SupplementSheet, SupplementsToday } from '../components/Supplements'
import { currentWeekStart, dateOfDay, parseIso, todayIso } from '../lib/weeks'
import { dayTotals } from '../services/shoppingListEngine'
import { formatCompact, formatQuantity } from '../lib/units'
import { todayIndex } from '../lib/ids'
import { t, dayLong, dayShort, locale, tp } from '../i18n'

/** Giorno senza pasti: un gattino diverso a ogni giorno. */
const EMPTY_DAY: Mascot[] = ['zenitsu-pizza', 'mochi-chef', 'zenitsu-fish', 'mochi-rice', 'mochi-milk', 'pair-cooking', 'mochi-list']

export function TodayView() {
  const { db, members, commit } = useStore()
  const { day, setDay, setMemberId, showToast, celebrate, weekStart, addFood, setAddFood } = useUi()
  const { navHidden } = useOverlay()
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
  const [suppOpen, setSuppOpen] = useState(false)
  const [addMenu, setAddMenu] = useState(false)
  const [shared, setShared] = useState(false)
  const sharedMeals = useMemo(() => (shared && members.length > 1 ? buildSharedDayMeals(db, weekStart, day) : []), [shared, members.length, db, weekStart, day])
  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])

  // «Aggiungi alimento» dal menu del PC, premuto da un'altra schermata
  const firstMeal = meals[0]?.id
  useEffect(() => {
    if (!addFood) return
    setAddFood(false)
    if (state === 'no-week-plan') commit((d) => startEmptyWeek(d, member.id, weekStart))
    if (state !== 'ended') setItemSheet({ mealId: firstMeal })
  }, [addFood, setAddFood, state, firstMeal, commit, member.id, weekStart])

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
  const dateLabel = parseIso(dateIso).toLocaleDateString(locale(), { ...(day === today ? { weekday: 'long' } : {}), day: 'numeric', month: 'long' })

  return (
    <>
      <PageHeader right={<HeaderActions />}><WeekTitle /></PageHeader>

      <MemberPills members={members} value={member.id} onChange={setMemberId} />

      <div className="mx-auto mt-3 grid max-w-[640px] grid-cols-7 gap-1 md:gap-2" role="tablist" aria-label={t('Giorno della settimana')}>
        {DAY_INDEXES.map((d) => (
          <button key={d} role="tab" aria-selected={day === d} onClick={() => setDay(d)} aria-label={d === today ? `${dayShort(d)} (${t('oggi')})` : undefined}
            className={`day state ${d === today && day !== d ? '!text-primary ring-1 ring-inset ring-primary' : ''}`} data-on={day === d}>
            {dayShort(d)}
          </button>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 px-1">
        <h2 className="text-title-medium">{day === today ? t('Oggi') : dayLong(day)} <span className="text-body-medium text-on-surface-variant">{dateLabel}</span></h2>
        {members.length > 1 && (
          <Chip selected={shared} onClick={() => setShared((s) => !s)} leading={<Group size={18} />}>{t('Cuciniamo insieme')}</Chip>
        )}
      </div>

      <div className="mt-3"><SupplementsToday memberId={member.id} date={dateIso} /></div>

      {!shared && state === 'no-week-plan' && <WeekSetup memberId={member.id} weekStart={weekStart} />}
      {!shared && state === 'ended' && <EndedNotice memberId={member.id} />}

      {!shared && state === 'ok' && <div className="mt-2">
        <MascotPeek kind="mochi" side="right">
          <Stats items={[
            { label: t('Alimenti'), value: totals.foods },
            { label: t('Pasti'), value: `${doneCount}/${meals.length}` },
            { label: t('Peso'), value: totals.grams > 0 ? formatQuantity(totals.grams, 'g') : '—' },
          ]}>
            {meals.length > 0 && <LinearProgress className="mt-3" value={doneCount} total={meals.length} label={t('Pasti completati')} />}
          </Stats>
        </MascotPeek>
      </div>}

      {shared && (
        <div className="mt-3 space-y-3 flex flex-col md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0 xl:grid-cols-3">
          {sharedMeals.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3">
              <EmptyCard mascot={<MascotImg kind="pair-cooking" className="mx-auto h-28 w-auto" />} title={t('Nessun pasto in comune')} text={t('Aggiungi alimenti ai piani dei membri per vedere le dosi aggregate.')} />
            </div>
          ) : sharedMeals.map((sm) => (
            <section key={sm.key} className="card card-filled overflow-hidden">
              <header className="flex items-center gap-3 px-4 pb-2 pt-4">
                <MealIcon name={sm.name} size={20} className="shrink-0 text-primary" />
                <span className="min-w-0 flex-1 truncate text-title-medium">{sm.name}</span>
                <div className="flex items-center gap-1">
                  {sm.members.map((mm) => {
                    const mObj = memberMap.get(mm.memberId)
                    if (!mObj) return null
                    return (
                      <button key={mm.memberId} type="button" disabled={future}
                        aria-label={t(mm.done ? '{name}: completato' : '{name}: da completare', { name: `${mObj.name} · ${sm.name}` })}
                        onClick={() => commit((d) => setMealDone(d, mm.memberId, day, mm.mealId, !mm.done, weekStart))}
                        className={`state inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full transition-opacity ${mm.done ? 'ring-2 ring-inset ring-primary' : 'opacity-65 hover:opacity-100'}`}>
                        <Avatar member={mObj} size={28} />
                      </button>
                    )
                  })}
                </div>
              </header>
              <ul className="pb-3">
                {sm.items.map((it) => (
                  <li key={`${it.foodId}|${it.unit}`} className="flex items-center gap-3 px-4 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body-large">{it.name}</span>
                      {it.perMember.length > 1 && (
                        <span className="mt-0.5 flex flex-wrap gap-1">
                          {it.perMember.map((p) => (
                            <span key={p.memberId} className="inline-block rounded-full bg-surface-container-highest px-2 py-0.5 text-label-small text-on-surface-variant">
                              {memberMap.get(p.memberId)?.name ?? '?'} {formatCompact(p.quantity, it.unit)}
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-title-small tabular-nums text-primary">{formatQuantity(it.total, it.unit)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {!shared && state === 'ok' && <div className="mt-3 space-y-3 flex flex-col md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0 xl:grid-cols-3">
        <AnimatePresence initial={false}>
          {meals.map((meal, i) => (
            <motion.section key={meal.id} layout className="card card-filled overflow-hidden"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.04 } }}
              exit={{ opacity: 0, x: 90, scale: 0.92 }} transition={SPATIAL}>
              <header className="flex items-center gap-1 pr-3 pt-1 text-body-medium text-on-surface-variant">
                <button className="state flex min-h-[56px] min-w-0 flex-1 items-center gap-3 rounded-md py-2 pl-4 text-left" aria-label={t('Modifica pasto {name}', { name: meal.name })} onClick={() => setMealSheet({ meal })}>
                  <MealIcon name={meal.name} size={20} className="shrink-0 text-primary" />
                  <span className={`truncate text-title-medium text-on-surface ${isDone(meal.id) ? 'line-through' : ''}`}>{meal.name}</span>
                  <span className="shrink-0">{meal.items.length === 0 ? t('Nessun alimento') : tp(meal.items.length, '{n} alimento', '{n} alimenti', { n: meal.items.length })}</span>
                </button>
                <button type="button" role="checkbox" aria-checked={isDone(meal.id)} disabled={future || (meal.items.length === 0 && !isDone(meal.id))}
                  aria-label={t(isDone(meal.id) ? '{name}: completato' : '{name}: da completare', { name: meal.name })} onClick={(e) => toggleMeal(e, meal.id, meal.name)}
                  className={`icon-btn state ${isDone(meal.id) ? 'icon-btn-filled' : 'icon-btn-tonal'}`}>
                  <Check />
                </button>
              </header>
              <ul className="pb-2">
                <AnimatePresence initial={false}>
                  {meal.items.map((it) => {
                    const name = foodById(db, it.foodId)?.name ?? '—'
                    return (
                      <motion.li key={it.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 90 }} transition={SPATIAL}>
                        <ListRow label={t('Rimuovi {name}', { name })} onDelete={() => commit((d) => removeItem(d, member.id, day, it.id, weekStart))}>
                          <button className={`state flex min-h-[48px] w-full items-center gap-3 px-4 py-2 text-left ${isDone(meal.id) ? 'opacity-70' : ''}`} onClick={() => setItemSheet({ mealId: meal.id, item: it })}>
                            <span className="min-w-0 flex-1"><span className="block truncate text-body-large">{name}</span></span>
                            <span className="shrink-0 text-body-medium tabular-nums text-on-surface-variant">{formatQuantity(it.quantity, it.unit)}</span>
                          </button>
                        </ListRow>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
                <li>
                  <button className="state flex min-h-[48px] w-full items-center gap-2 px-4 py-2 text-label-large text-primary" aria-label={t('Aggiungi alimento a {name}', { name: meal.name })} onClick={() => setItemSheet({ mealId: meal.id })}><Add size={20} />{t('Aggiungi alimento')}</button>
                </li>
              </ul>
            </motion.section>
          ))}
        </AnimatePresence>

        {meals.length === 0 && (
          <div className="md:col-span-2 xl:col-span-3"><EmptyCard mascot={<MascotImg kind={EMPTY_DAY[day % EMPTY_DAY.length]} className="mx-auto h-28 w-auto" />} title={t('Nessun pasto per questo giorno')} text={t('Aggiungi un pasto per iniziare a pianificare.')} /></div>
        )}

        <button className="btn btn-outlined state md:col-span-2 md:justify-self-center xl:col-span-3" onClick={() => setMealSheet({})}><Add size={20} />{t('Aggiungi pasto')}</button>
      </div>}

      <Fab label={addMenu ? t('Chiudi') : t('Aggiungi')} icon={addMenu ? <Close /> : undefined} onClick={() => setAddMenu((v) => !v)} />

      {createPortal(
        <AnimatePresence>
          {addMenu && (
            <motion.div data-nav-hidden={navHidden || undefined} className="fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
              <div className="absolute inset-0 bg-scrim/35" onClick={() => setAddMenu(false)} />
              <div role="menu" aria-label={t('Cosa vuoi aggiungere?')}
                className="fab-menu fixed right-4 flex flex-col items-end gap-2.5 md:left-6 md:right-auto md:top-20 md:items-start">
                {state !== 'ended' && (
                  <motion.button type="button" role="menuitem" initial={{ opacity: 0, y: 10, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.92 }} transition={SPATIAL_FAST}
                    className="state flex min-h-[48px] items-center gap-3 rounded-full bg-primary-container px-5 py-2.5 text-label-large text-on-primary-container shadow-2"
                    onClick={() => {
                      setAddMenu(false)
                      if (state === 'no-week-plan') commit((d) => startEmptyWeek(d, member.id, weekStart))
                      setItemSheet({ mealId: meals[0]?.id })
                    }}>
                    <Restaurant size={20} />{t('Alimento')}
                  </motion.button>
                )}
                <motion.button type="button" role="menuitem" initial={{ opacity: 0, y: 10, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.92 }} transition={{ ...SPATIAL_FAST, delay: 0.03 }}
                  className="state flex min-h-[48px] items-center gap-3 rounded-full bg-primary-container px-5 py-2.5 text-label-large text-on-primary-container shadow-2"
                  onClick={() => { setAddMenu(false); setSuppOpen(true) }}>
                  <Pill size={20} />{t('Integratore')}
                </motion.button>
                {state !== 'ended' && (
                  <motion.button type="button" role="menuitem" initial={{ opacity: 0, y: 10, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.92 }} transition={{ ...SPATIAL_FAST, delay: 0.06 }}
                    className="state flex min-h-[48px] items-center gap-3 rounded-full bg-primary-container px-5 py-2.5 text-label-large text-on-primary-container shadow-2"
                    onClick={() => { setAddMenu(false); setMealSheet({}) }}>
                    <Add size={20} />{t('Pasto')}
                  </motion.button>
                )}
              </div>
              <button type="button" onClick={() => setAddMenu(false)} aria-label={t('Chiudi')}
                className="fab fab-float state !fixed right-4 md:hidden">
                <Close />
              </button>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}

      <ItemSheet open={!!itemSheet} onClose={() => setItemSheet(null)} memberId={member.id} day={day} mealId={itemSheet?.mealId} item={itemSheet?.item} />
      <MealSheet open={!!mealSheet} onClose={() => setMealSheet(null)} memberId={member.id} day={day} meal={mealSheet?.meal} />
      <SupplementSheet open={suppOpen} onClose={() => setSuppOpen(false)} memberId={member.id} />
    </>
  )
}
