import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDownward, ArrowUpward, Check, DeleteSweep, RestartAlt, ShoppingCart, Storefront, Tune } from '../components/icons'
import { Accordion, Avatar, Chip, ConfirmButton, EmptyCard, LinearProgress, PageHeader, Segmented, Sheet, Stats, TextArea, TextField } from '../components/ui'
import { Fab, HeaderActions } from '../components/Chrome'
import { MascotImg, MascotPeek } from '../components/Mascots'
import { SPATIAL } from '../lib/motion'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { DAY_INDEXES, type DayIndex, type ExtraItem, type FoodCategory, type ShoppingLine } from '../types'
import { NO_FILTERS, buildShoppingList, extraChecked, groupByCategory, liveExtras, parseExtraLines, shoppingProgress } from '../services/shoppingListEngine'
import { addExtra, addExtras, checkLine, emptyShoppingList, hideLine, removeExtra, resetShopping, restoreLines, setPurchaseQuantity, toggleExtra, uncheckLine } from '../services/dbOps'
import { FOOD_CATEGORIES } from '../lib/foodMatch'
import { ListRow } from '../components/ListRow'
import { PantryPanel } from '../components/PantryPanel'
import { formatCompact, formatQuantity, round2 } from '../lib/units'
import { currentWeekStart, shiftWeek } from '../lib/weeks'
import { t, dayShort, tp } from '../i18n'

export function ShoppingView() {
  const { db, members, commit } = useStore()
  const { filters, setFilters, grouped, setGrouped, netPantry, setNetPantry, categoryOrder, setCategoryOrder, celebrate, showToast } = useUi()
  const [extraOpen, setExtraOpen] = useState(false)
  const [aisleOpen, setAisleOpen] = useState(false)
  const [marketMode, setMarketMode] = useState(false)
  const [mode, setMode] = useState<'list' | 'pantry'>('list')
  const [next, setNext] = useState(false) // spesa per la prossima settimana
  const weekStart = next ? shiftWeek(currentWeekStart(), 1) : currentWeekStart()
  const [drafts, setDrafts] = useState<Record<string, string>>({}) // quantità modificate in lista, finché non si spunta

  // Modalità supermercato: mantiene lo schermo acceso con Screen Wake Lock API (se supportato)
  useEffect(() => {
    if (!marketMode || mode !== 'list') return
    let sentinel: { release: () => Promise<void> } | null = null
    let cancelled = false
    const acquire = async () => {
      try {
        const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
        if (wl && !cancelled) sentinel = await wl.request('screen')
      } catch { /* non supportato o negato */ }
    }
    void acquire()
    const onVis = () => { if (document.visibilityState === 'visible') void acquire() }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVis)
      void sentinel?.release().catch(() => {})
    }
  }, [marketMode, mode])

  const lines = useMemo(() => buildShoppingList(db, filters, false, weekStart), [db, filters, weekStart])
  const hiddenKeys = useMemo(() => buildShoppingList(db, filters, true, weekStart).filter((l) => l.hidden).map((l) => l.key), [db, filters, weekStart])
  const extras = liveExtras(db)
  const progress = shoppingProgress(db, lines)
  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])
  // da comprare in alto; già prese o già coperte dalla dispensa in fondo, come gli articoli da ripristinare
  const settled = (l: ShoppingLine) => l.checked || l.inPantry >= l.total
  const active = lines.filter((l) => !settled(l))
  const done = lines.filter(settled)
  const useGrouped = grouped || marketMode
  const sections = (useGrouped ? groupByCategory(active, categoryOrder) : [{ category: '', lines: active }]).filter((x) => x.lines.length > 0)

  const renderLine = (l: ShoppingLine) => {
    const netNeed = round2(Math.max(0, l.total - l.inPantry))
    const subtitle = netPantry && l.inPantry > 0
      ? [t('Da comprare: {qty}', { qty: formatQuantity(netNeed, l.unit) }), t('Servono {qty}', { qty: formatQuantity(l.total, l.unit) }), t('In dispensa: {qty}', { qty: formatQuantity(l.inPantry, l.unit) })].join(' · ')
      : [t('Servono {qty}', { qty: formatQuantity(l.total, l.unit) }), l.inPantry > 0 && t('In dispensa: {qty}', { qty: formatQuantity(l.inPantry, l.unit) })].filter(Boolean).join(' · ')
    return (
                  <motion.li key={l.key} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 90 }} transition={SPATIAL}>
                    <ListRow label={t('Rimuovi {name}', { name: l.name })} onDelete={() => commit((d) => hideLine(d, l.key))}>
                      <div className={`flex min-h-[72px] items-center gap-4 px-4 py-2 ${l.checked ? 'opacity-70' : ''}`}>
                        <CheckBubble checked={l.checked} label={t(l.checked ? '{name}: da comprare' : '{name}: preso', { name: l.name })} onClick={(e) => onToggleLine(e, l)} />
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-body-large ${l.checked ? 'line-through' : ''}`}>{l.name}</span>
                          <span className="block truncate text-body-small text-on-surface-variant">{subtitle}</span>
                          {l.perMember.length > 1 && (
                            <span className="mt-0.5 flex flex-wrap gap-1">
                              {l.perMember.map((p) => <span key={p.memberId} className="inline-block rounded-full bg-surface-container-highest px-2 py-0.5 text-label-small text-on-surface-variant">{memberMap.get(p.memberId)?.name ?? '?'} {formatCompact(p.quantity, l.unit)}</span>)}
                            </span>
                          )}
                        </span>
                        <span className="flex shrink-0 items-baseline gap-1">
                          <input className="h-10 w-16 rounded-xs border border-outline bg-transparent px-2 text-right text-title-medium tabular-nums focus:border-primary focus:ring-1 focus:ring-inset focus:ring-primary focus:outline-none" inputMode="decimal" value={shownQty(l)} aria-label={t('Quantità di {name}', { name: l.name })}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => setDrafts((d) => ({ ...d, [l.key]: e.target.value }))} onBlur={() => onQtyBlur(l)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
                          <span className="text-label-medium text-on-surface-variant">{l.unit}</span>
                        </span>
                      </div>
                    </ListRow>
                  </motion.li>
    )
  }

  const toggleMember = (id: string) => setFilters({ ...filters, excludedMemberIds: filters.excludedMemberIds.includes(id) ? filters.excludedMemberIds.filter((x) => x !== id) : [...filters.excludedMemberIds, id] })
  const toggleDay = (d: DayIndex) => setFilters({ ...filters, excludedDays: filters.excludedDays.includes(d) ? filters.excludedDays.filter((x) => x !== d) : [...filters.excludedDays, d] })
  const setDays = (included: DayIndex[]) => setFilters({ ...filters, excludedDays: DAY_INDEXES.filter((d) => !included.includes(d)) })
  const includedDays = DAY_INDEXES.filter((d) => !filters.excludedDays.includes(d))
  const sameDays = (a: DayIndex[]) => a.length === includedDays.length && a.every((d) => includedDays.includes(d))

  const celebrateIfDone = (e: React.MouseEvent, willBeDone: number) => {
    if (progress.total > 0 && willBeDone === progress.total) celebrate(e.clientX, e.clientY, t('Spesa completata!'), 'zenitsu-cart')
  }
  /** quantità proposta: quanto serve, o quanto manca se in casa ce n'è già un po' */
  const proposed = (l: ShoppingLine) => (l.inPantry > 0 && l.total > l.inPantry ? round2(l.total - l.inPantry) : l.total)
  const purchaseOf = (l: ShoppingLine) => db.pantry.purchases[`${l.key}|${db.shopping.resetAt}`]
  const shownQty = (l: ShoppingLine) => drafts[l.key] ?? String(l.checked ? purchaseOf(l)?.quantity ?? '' : proposed(l))
  const parseQty = (v: string | undefined): number | null => {
    const n = Number((v ?? '').replace(',', '.'))
    return v !== undefined && v.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null
  }
  const dropDraft = (key: string) => setDrafts((d) => { const { [key]: _gone, ...rest } = d; return rest })
  const onToggleLine = (e: React.MouseEvent, l: ShoppingLine) => {
    if (l.checked) { dropDraft(l.key); return commit((d) => uncheckLine(d, l.key)) }
    const qty = parseQty(drafts[l.key]) ?? proposed(l) // quanto scritto in lista, altrimenti quanto propone l'app: entra in dispensa
    commit((d) => checkLine(d, l, qty > 0 ? qty : null))
    dropDraft(l.key)
    celebrateIfDone(e, progress.done + 1)
  }
  const onQtyBlur = (l: ShoppingLine) => {
    if (!l.checked || drafts[l.key] === undefined) return
    const n = parseQty(drafts[l.key])
    if (n !== null) commit((d) => setPurchaseQuantity(d, l, n))
    dropDraft(l.key)
  }
  /** tutta la settimana guardata, anche le righe che i filtri nascondono */
  const onEmptyList = () => {
    commit((d) => emptyShoppingList(d, buildShoppingList(d, NO_FILTERS, true, weekStart).map((l) => l.key)))
    setDrafts({})
    showToast(t('Lista svuotata'))
  }
  const onToggleExtra = (e: React.MouseEvent, x: ExtraItem) => {
    const was = extraChecked(db, x)
    commit((d) => toggleExtra(d, x.id, !was))
    if (!was) celebrateIfDone(e, progress.done + 1)
  }

  const remaining = progress.total - progress.done
  const filterSummary = `${tp(members.length - filters.excludedMemberIds.length, '{n} persona', '{n} persone', { n: members.length - filters.excludedMemberIds.length })} · ${tp(DAY_INDEXES.length - filters.excludedDays.length, '{n} giorno', '{n} giorni', { n: DAY_INDEXES.length - filters.excludedDays.length })}`
  const excludedCount = filters.excludedMemberIds.length + filters.excludedDays.length

  return (
    <>
      <PageHeader title={t('Spesa')} right={<HeaderActions />} />

      <Segmented value={mode} onChange={(v) => setMode(v as 'list' | 'pantry')} options={[{ id: 'list', label: t('Lista') }, { id: 'pantry', label: t('Dispensa') }]} />

      {mode === 'list' && <div className="mt-2"><Segmented value={next ? 'next' : 'this'} onChange={(v) => setNext(v === 'next')} options={[{ id: 'this', label: t('Questa settimana') }, { id: 'next', label: t('Prossima settimana') }]} /></div>}

      {mode === 'pantry' ? <PantryPanel fabOpen /> : <>
      <MascotPeek kind="zenitsu" side="left">
        <Stats items={[
          { label: t('Da comprare'), value: <>{remaining}{excludedCount > 0 && <span className="text-primary">*</span>}</> },
          { label: t('Presi'), value: progress.done },
          { label: t('Totale'), value: progress.total },
        ]}>
          {progress.total > 0 && <LinearProgress className="mt-3" value={progress.done} total={progress.total} label={t('Articoli presi')} />}
        </Stats>
      </MascotPeek>

      {/* ---- Barra filtri: escludi membri / giorni ---- */}
      <div className="mt-3">
      <Accordion id="shop-filters" mascot="zenitsu-cart" title={t('Filtri di calcolo')} icon={<Tune />} summary={filterSummary} defaultOpen>
        <p className="label !mt-0">{t('Per chi')}</p>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {members.map((m) => {
            const on = !filters.excludedMemberIds.includes(m.id)
            return (
              <Chip key={m.id} onClick={() => toggleMember(m.id)} selected={on} leading={<Avatar member={m} size={24} />} trailing={on ? <Check size={18} /> : undefined}>{m.name}</Chip>
            )
          })}
        </div>
        <p className="label">{t('Giorni')}</p>
        <div className="grid max-w-[560px] grid-cols-7 gap-1.5">
          {DAY_INDEXES.map((d) => {
            const on = !filters.excludedDays.includes(d)
            return <button key={d} aria-pressed={on} onClick={() => toggleDay(d)} className="day state" data-on={on}>{dayShort(d)}</button>
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Chip selected={sameDays([0, 1, 2, 3, 4, 5, 6])} onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}>{t('Tutta la settimana')}</Chip>
          <Chip selected={sameDays([0, 1, 2, 3, 4])} onClick={() => setDays([0, 1, 2, 3, 4])}>{t('Senza weekend')}</Chip>
          <Chip selected={sameDays([0, 1, 2, 3])} onClick={() => setDays([0, 1, 2, 3])}>{t('Lun–Gio')}</Chip>
          {excludedCount > 0 && <Chip onClick={() => setFilters({ excludedMemberIds: [], excludedDays: [] })}><RestartAlt size={18} />{t('Azzera filtri')}</Chip>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Segmented value={grouped ? 'cat' : 'az'} onChange={(v) => setGrouped(v === 'cat')} options={[{ id: 'az', label: t('A–Z') }, { id: 'cat', label: t('Per categoria') }]} />
          <Chip selected={netPantry} onClick={() => setNetPantry(!netPantry)}>{t('Al netto della dispensa')}</Chip>
          <Chip selected={marketMode} onClick={() => setMarketMode((m) => !m)} leading={<Storefront size={18} />}>{marketMode ? t('Supermercato · schermo acceso') : t('Modalità supermercato')}</Chip>
          {useGrouped && (
            <button type="button" className="btn btn-text state" onClick={() => setAisleOpen(true)}>{t('Ordina corsie')}</button>
          )}
        </div>
      </Accordion>
      </div>

      {marketMode && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-primary-container px-4 py-2.5 text-on-primary-container" role="status">
          <span className="flex min-w-0 items-center gap-2 text-body-medium font-medium">
            <Storefront size={20} className="shrink-0" />
            <span className="truncate">{t('Modalità supermercato · schermo acceso')}</span>
          </span>
          <button type="button" className="btn btn-text state shrink-0 !text-on-primary-container" onClick={() => setMarketMode(false)}>{t('Esci')}</button>
        </div>
      )}

      {/* ---- Lista aggregata ---- */}
      <div className="mt-3 space-y-3">
        {lines.length === 0 && (
          <EmptyCard mascot={<MascotImg kind="mochi-list" className="mx-auto h-24 w-auto" />} title={t('Niente da comprare')}
            text={hiddenKeys.length > 0 ? t('Gli articoli del piano sono stati eliminati da questa lista: con «Ripristina» tornano.') : excludedCount > 0 ? t('I filtri attuali escludono tutti i piani: riattiva qualche membro o giorno.') : t('Aggiungi alimenti ai piani per generare la spesa.')} />
        )}
        {sections.map((s) => (
          <section key={s.category || 'all'} className="card card-filled overflow-hidden">
            <header className="flex justify-between px-4 pb-1 pt-4 text-title-small text-on-surface-variant">
              <span>{s.category ? t(s.category) : t('Articoli')}</span>
              <span className="tabular-nums">{s.lines.filter((l) => !l.checked).length}/{s.lines.length}</span>
            </header>
            <ul className="pb-2">
              {/* una riga eliminata esce scorrendo di lato */}
              <AnimatePresence initial={false}>
                {s.lines.map(renderLine)}
              </AnimatePresence>
            </ul>
          </section>
        ))}

        {extras.length > 0 && (
          <section className="card card-filled overflow-hidden">
            <header className="flex justify-between px-4 pb-1 pt-4 text-title-small text-on-surface-variant">
              <span>{t('Extra')}</span>
              <span className="tabular-nums">{extras.filter((x) => !extraChecked(db, x)).length}/{extras.length}</span>
            </header>
            <ul className="pb-2">
              <AnimatePresence initial={false}>
                {extras.map((x) => {
                  const done = extraChecked(db, x)
                  return (
                    <motion.li key={x.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 90 }} transition={SPATIAL}>
                      <ListRow label={t('Rimuovi {name}', { name: x.name })} onDelete={() => commit((d) => removeExtra(d, x.id))}>
                        <div className={`flex min-h-[72px] items-center gap-4 px-4 py-2 ${done ? 'opacity-70' : ''}`}>
                          <CheckBubble checked={done} label={t(done ? '{name}: da comprare' : '{name}: preso', { name: x.name })} onClick={(e) => onToggleExtra(e, x)} />
                          <span className={`min-w-0 flex-1 truncate text-body-large ${done ? 'line-through' : ''}`}>{x.name}</span>
                          {x.quantity && <span className="shrink-0 text-title-small text-on-surface-variant">{x.quantity}</span>}
                        </div>
                      </ListRow>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          </section>
        )}

        {done.length > 0 && (
          <section className="card card-filled overflow-hidden" data-testid="settled-lines">
            <header className="flex justify-between px-4 pb-1 pt-4 text-title-small text-on-surface-variant">
              <span>{t('Già presi o in dispensa')}</span>
              <span className="tabular-nums">{done.length}</span>
            </header>
            <ul className="pb-2">
              <AnimatePresence initial={false}>
                {done.map(renderLine)}
              </AnimatePresence>
            </ul>
          </section>
        )}

        {hiddenKeys.length > 0 && (
          <button className="btn btn-tonal state w-full" onClick={() => commit((d) => restoreLines(d, hiddenKeys))}>
            <RestartAlt size={20} />{tp(hiddenKeys.length, '{n} articolo eliminato · Ripristina', '{n} articoli eliminati · Ripristina', { n: hiddenKeys.length })}
          </button>
        )}

        {progress.total > 0 && (
          <ConfirmButton className="btn btn-outlined w-full" title={t('Iniziare una nuova spesa?')} text={t('Le spunte e gli extra già presi verranno azzerati.')} label={<><RestartAlt size={20} />{t('Nuova spesa · resetta spunte')}</>}
            onConfirm={() => commit(resetShopping)} />
        )}
        {progress.total > 0 && (
          <ConfirmButton className="btn btn-danger w-full" title={t('Svuotare la lista?')} text={t('Toglie tutti gli articoli e gli extra, per tutta la famiglia, anche quelli nascosti dai filtri. Ciò che hai già preso resta in dispensa e il piano non cambia. Gli articoli del piano si possono ripristinare, gli extra no.')}
            label={<><DeleteSweep size={20} />{t('Svuota lista')}</>} onConfirm={onEmptyList} />
        )}
      </div>

      <Fab label={t('Aggiungi voce extra')} onClick={() => setExtraOpen(true)} />
      <ExtraSheet open={extraOpen} onClose={() => setExtraOpen(false)} />
      <AisleOrderSheet open={aisleOpen} onClose={() => setAisleOpen(false)} order={categoryOrder} onChange={(nextOrder) => { setCategoryOrder(nextOrder); showToast(t('Ordine corsie aggiornato')) }} />
      </>}
    </>
  )
}

/** «Preso»: icon button con selezione; a riposo tonale con il carrello, da preso pieno con la spunta. */
function CheckBubble({ checked, label, onClick }: { checked: boolean; label: string; onClick: (e: React.MouseEvent) => void }) {
  return (
    <button type="button" onClick={onClick} role="checkbox" aria-checked={checked} aria-label={label}
      className={`icon-btn state ${checked ? 'icon-btn-filled' : 'icon-btn-tonal'}`}>
      {checked ? <Check /> : <ShoppingCart />}
    </button>
  )
}

function ExtraSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { commit } = useStore()
  const { showToast } = useUi()
  const [bulk, setBulk] = useState(false)
  const [name, setName] = useState('')
  const [qty, setQty] = useState('')
  const [text, setText] = useState('')
  const parsed = useMemo(() => (bulk ? parseExtraLines(text) : []), [bulk, text])
  const valid = bulk ? parsed.length > 0 : name.trim().length > 0
  const save = () => {
    if (!valid) return
    if (bulk) {
      commit((d) => addExtras(d, parsed))
      showToast(tp(parsed.length, '{n} voce extra aggiunta', '{n} voci extra aggiunte', { n: parsed.length }))
      setText('')
    } else {
      commit((d) => addExtra(d, name, qty))
      setName(''); setQty('')
    }
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title={t('Voce extra')}
      action={{ label: bulk && parsed.length > 1 ? t('Aggiungi ({n})', { n: parsed.length }) : t('Aggiungi'), name: t('Aggiungi alla spesa'), disabled: !valid, onClick: save }}>
      <Segmented value={bulk ? 'bulk' : 'one'} onChange={(v) => setBulk(v === 'bulk')}
        options={[{ id: 'one', label: t('Singola voce') }, { id: 'bulk', label: t('Lista veloce') }]} />
      {!bulk ? (
        <>
          <p className="mt-3 text-body-medium text-on-surface-variant">{t('Articoli non legati alla dieta (es. carta forno, detersivo).')}</p>
          <TextField label={t('Nome')} className="mt-4" value={name} autoFocus placeholder={t('Carta forno')} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
          <TextField label={t('Quantità (facoltativa)')} className="mt-4" value={qty} placeholder={t('2 rotoli')} onChange={(e) => setQty(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
        </>
      ) : (
        <>
          <p className="mt-3 text-body-medium text-on-surface-variant">{t('Incolla o scrivi una voce per riga (es. «Carta forno», «Detersivo x2», «Acqua · 6 bottiglie»).')}</p>
          <TextArea label={t('Lista veloce')} className="mt-3" rows={5} value={text} autoFocus
            placeholder={t('Carta forno\nDetersivo piatti x2\nAcqua · 6 bottiglie')} onChange={(e) => setText(e.target.value)} />
          {parsed.length > 0 && (
            <p className="mt-2 text-body-small text-primary">{tp(parsed.length, '{n} voce riconosciuta', '{n} voci riconosciute', { n: parsed.length })}</p>
          )}
        </>
      )}
    </Sheet>
  )
}

function AisleOrderSheet({ open, onClose, order, onChange }: {
  open: boolean; onClose: () => void; order: FoodCategory[]; onChange: (next: FoodCategory[]) => void
}) {
  const [list, setList] = useState<FoodCategory[]>(order)
  useEffect(() => { if (open) setList(order) }, [open, order])
  const move = (idx: number, dir: -1 | 1) => {
    const j = idx + dir
    if (j < 0 || j >= list.length) return
    const next = [...list]
    ;[next[idx], next[j]] = [next[j], next[idx]]
    setList(next)
  }
  return (
    <Sheet open={open} onClose={onClose} title={t('Ordine corsie')}
      action={{ label: t('Salva'), onClick: () => { onChange(list); onClose() } }}>
      <p className="text-body-medium text-on-surface-variant">{t('Imposta l\'ordine delle categorie per seguire il giro del tuo supermercato.')}</p>
      <ul className="mt-3 space-y-1.5">
        {list.map((cat, i) => (
          <li key={cat} className="box flex items-center gap-2 !py-2">
            <span className="min-w-0 flex-1 truncate text-body-medium font-medium">{t(cat)}</span>
            <button type="button" className="icon-btn state" disabled={i === 0} aria-label={t('Sposta su {name}', { name: t(cat) })} onClick={() => move(i, -1)}><ArrowUpward size={18} /></button>
            <button type="button" className="icon-btn state" disabled={i === list.length - 1} aria-label={t('Sposta giù {name}', { name: t(cat) })} onClick={() => move(i, 1)}><ArrowDownward size={18} /></button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-text state mt-3" onClick={() => setList([...FOOD_CATEGORIES])}>{t('Ripristina ordine predefinito')}</button>
    </Sheet>
  )
}
