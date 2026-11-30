import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Plus, RotateCcw, ShoppingCart, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { PageHeader, Segmented, Sheet, ConfirmButton, EmptyCard, Avatar, Accordion } from '../components/ui'
import { Fab, HeaderActions } from '../components/Chrome'
import { MascotImg, MascotPeek } from '../components/Mascots'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { DAY_INDEXES, type DayIndex, type ExtraItem, type ShoppingLine } from '../types'
import { buildShoppingList, extraChecked, groupByCategory, liveExtras, shoppingProgress } from '../services/shoppingListEngine'
import { addExtra, checkLine, hideLine, removeExtra, resetShopping, restoreLines, setPurchaseQuantity, toggleExtra, uncheckLine } from '../services/dbOps'
import { PantryPanel } from '../components/PantryPanel'
import { formatCompact, formatQuantity, round2 } from '../lib/units'
import { currentWeekStart, shiftWeek } from '../lib/weeks'
import { t, dayShort, tp } from '../i18n'

export function ShoppingView() {
  const { db, members, commit } = useStore()
  const { filters, setFilters, grouped, setGrouped, celebrate } = useUi()
  const [extraOpen, setExtraOpen] = useState(false)
  const [mode, setMode] = useState<'list' | 'pantry'>('list')
  const [next, setNext] = useState(false) // spesa per la prossima settimana
  const weekStart = next ? shiftWeek(currentWeekStart(), 1) : currentWeekStart()
  const [drafts, setDrafts] = useState<Record<string, string>>({}) // quantità modificate in lista, finché non si spunta

  const lines = useMemo(() => buildShoppingList(db, filters, false, weekStart), [db, filters, weekStart])
  const hiddenKeys = useMemo(() => buildShoppingList(db, filters, true, weekStart).filter((l) => l.hidden).map((l) => l.key), [db, filters, weekStart])
  const extras = liveExtras(db)
  const progress = shoppingProgress(db, lines)
  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])
  const sections = grouped ? groupByCategory(lines) : [{ category: '', lines }]

  const toggleMember = (id: string) => setFilters({ ...filters, excludedMemberIds: filters.excludedMemberIds.includes(id) ? filters.excludedMemberIds.filter((x) => x !== id) : [...filters.excludedMemberIds, id] })
  const toggleDay = (d: DayIndex) => setFilters({ ...filters, excludedDays: filters.excludedDays.includes(d) ? filters.excludedDays.filter((x) => x !== d) : [...filters.excludedDays, d] })
  const setDays = (included: DayIndex[]) => setFilters({ ...filters, excludedDays: DAY_INDEXES.filter((d) => !included.includes(d)) })
  const includedDays = DAY_INDEXES.filter((d) => !filters.excludedDays.includes(d))
  const sameDays = (a: DayIndex[]) => a.length === includedDays.length && a.every((d) => includedDays.includes(d))

  const celebrateIfDone = (e: React.MouseEvent, willBeDone: number) => {
    if (progress.total > 0 && willBeDone === progress.total) celebrate(e.clientX, e.clientY, t('Spesa completata!'))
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
      <PageHeader title={t('Spesa')} subtitle={progress.total === 0 ? t('Nessun articolo') : remaining === 0 ? t('Tutto nel carrello!') : t('{n} da comprare', { n: remaining })} right={<HeaderActions />} />

      <Segmented value={mode} onChange={(v) => setMode(v as 'list' | 'pantry')} options={[{ id: 'list', label: t('Lista') }, { id: 'pantry', label: t('Dispensa') }]} />

      {mode === 'list' && <div className="mt-2"><Segmented value={next ? 'next' : 'this'} onChange={(v) => setNext(v === 'next')} options={[{ id: 'this', label: t('Questa settimana') }, { id: 'next', label: t('Prossima settimana') }]} /></div>}

      {mode === 'pantry' ? <PantryPanel fabOpen /> : <>
      <MascotPeek kind="zenitsu" side="left">
        <div className="card grid grid-cols-3 divide-x divide-line/70 py-3 text-center">
          <div><p className="text-[11px] font-semibold uppercase text-muted">{t('Da comprare')}</p><p className="font-bold tabular-nums">{remaining}{excludedCount > 0 && <span className="text-brand">*</span>}</p></div>
          <div><p className="text-[11px] font-semibold uppercase text-muted">{t('Presi')}</p><p className="font-bold tabular-nums">{progress.done}</p></div>
          <div><p className="text-[11px] font-semibold uppercase text-muted">{t('Totale')}</p><p className="font-bold tabular-nums">{progress.total}</p></div>
        </div>
      </MascotPeek>

      {/* ---- Barra filtri: escludi membri / giorni ---- */}
      <div className="mt-3">
      <Accordion id="shop-filters" title={t('Filtri di calcolo')} icon={<SlidersHorizontal size={20} />} summary={filterSummary} defaultOpen>
        <p className="label !mt-0">{t('Per chi')}</p>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {members.map((m) => {
            const on = !filters.excludedMemberIds.includes(m.id)
            return (
              <button key={m.id} aria-pressed={on} onClick={() => toggleMember(m.id)} className={`chip !pl-1.5 ${on ? 'chip-active' : 'opacity-70'}`}>
                <Avatar member={m} size={22} />{m.name}{!on && <X size={14} />}
              </button>
            )
          })}
        </div>
        <p className="label">{t('Giorni')}</p>
        <div className="grid grid-cols-7 gap-1.5">
          {DAY_INDEXES.map((d) => {
            const on = !filters.excludedDays.includes(d)
            return <button key={d} aria-pressed={on} onClick={() => toggleDay(d)} className={`chip justify-center !px-0 !text-xs ${on ? 'chip-active' : 'opacity-70'}`}>{dayShort(d)}</button>
          })}
        </div>
        <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
          <button className={`chip !text-xs ${sameDays([0, 1, 2, 3, 4, 5, 6]) ? 'border-brand' : ''}`} onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}>{t('Tutta la settimana')}</button>
          <button className={`chip !text-xs ${sameDays([0, 1, 2, 3, 4]) ? 'border-brand' : ''}`} onClick={() => setDays([0, 1, 2, 3, 4])}>{t('Senza weekend')}</button>
          <button className={`chip !text-xs ${sameDays([0, 1, 2, 3]) ? 'border-brand' : ''}`} onClick={() => setDays([0, 1, 2, 3])}>{t('Lun–Gio')}</button>
          {excludedCount > 0 && <button className="chip !text-xs text-brand" onClick={() => setFilters({ excludedMemberIds: [], excludedDays: [] })}><RotateCcw size={13} />{t('Azzera filtri')}</button>}
        </div>
        <div className="mt-3">
          <Segmented value={grouped ? 'cat' : 'az'} onChange={(v) => setGrouped(v === 'cat')} options={[{ id: 'az', label: t('A–Z') }, { id: 'cat', label: t('Per categoria') }]} />
        </div>
      </Accordion>
      </div>

      {/* ---- Lista aggregata ---- */}
      <div className="mt-3 space-y-3">
        {lines.length === 0 && (
          <EmptyCard mascot={<MascotImg kind="mochi-rice" className="mx-auto h-20 w-auto" />} title={t('Niente da comprare')}
            text={excludedCount > 0 ? t('I filtri attuali escludono tutti i piani: riattiva qualche membro o giorno.') : t('Aggiungi alimenti ai piani per generare la spesa.')} />
        )}
        {sections.map((s) => (
          <section key={s.category || 'all'} className="card overflow-hidden">
            <header className="flex justify-between border-b border-line/60 bg-line/20 px-4 py-2 text-xs font-semibold text-muted">
              <span>{s.category ? t(s.category) : t('Articoli')}</span>
              <span className="tabular-nums">{s.lines.filter((l) => !l.checked).length}/{s.lines.length}</span>
            </header>
            <ul className="divide-y divide-line/50">
              {/* una riga eliminata esce scorrendo di lato */}
              <AnimatePresence initial={false}>
                {s.lines.map((l) => (
                  <motion.li key={l.key} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 90 }} transition={{ type: 'spring', stiffness: 400, damping: 34 }}>
                    <ListRow label={t('Rimuovi {name}', { name: l.name })} onDelete={() => commit((d) => hideLine(d, l.key))}>
                      <div className={`flex items-center gap-3 px-4 py-3 ${l.checked ? 'opacity-60' : ''}`}>
                        <CheckBubble checked={l.checked} label={t(l.checked ? '{name}: da comprare' : '{name}: preso', { name: l.name })} onClick={(e) => onToggleLine(e, l)} />
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate font-semibold ${l.checked ? 'line-through' : ''}`}>{l.name}</span>
                          <span className="block truncate text-xs text-muted">{[t('Servono {qty}', { qty: formatQuantity(l.total, l.unit) }), l.inPantry > 0 && t('In dispensa: {qty}', { qty: formatQuantity(l.inPantry, l.unit) })].filter(Boolean).join(' · ')}</span>
                          {l.perMember.length > 1 && (
                            <span className="mt-0.5 flex flex-wrap gap-1">
                              {l.perMember.map((p) => <span key={p.memberId} className="inline-block rounded-full bg-line/70 px-2 py-0.5 text-[10px] font-medium text-muted">{memberMap.get(p.memberId)?.name ?? '?'} {formatCompact(p.quantity, l.unit)}</span>)}
                            </span>
                          )}
                        </span>
                        <span className="flex shrink-0 items-baseline gap-1">
                          <input className="w-16 rounded-lg border-b border-dashed border-line bg-transparent px-1 text-right font-bold tabular-nums focus:border-brand focus:bg-bg focus:outline-none" inputMode="decimal" value={shownQty(l)} aria-label={t('Quantità di {name}', { name: l.name })}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => setDrafts((d) => ({ ...d, [l.key]: e.target.value }))} onBlur={() => onQtyBlur(l)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
                          <span className="text-xs font-semibold text-muted">{l.unit}</span>
                        </span>
                      </div>
                    </ListRow>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </section>
        ))}

        {extras.length > 0 && (
          <section className="card overflow-hidden">
            <header className="flex justify-between border-b border-line/60 bg-line/20 px-4 py-2 text-xs font-semibold text-muted">
              <span>{t('Extra')}</span>
              <span className="tabular-nums">{extras.filter((x) => !extraChecked(db, x)).length}/{extras.length}</span>
            </header>
            <ul className="divide-y divide-line/50">
              <AnimatePresence initial={false}>
                {extras.map((x) => {
                  const done = extraChecked(db, x)
                  return (
                    <motion.li key={x.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 90 }} transition={{ type: 'spring', stiffness: 400, damping: 34 }}>
                      <ListRow label={t('Rimuovi {name}', { name: x.name })} onDelete={() => commit((d) => removeExtra(d, x.id))}>
                        <div className={`flex items-center gap-3 px-4 py-3 ${done ? 'opacity-60' : ''}`}>
                          <CheckBubble checked={done} label={t(done ? '{name}: da comprare' : '{name}: preso', { name: x.name })} onClick={(e) => onToggleExtra(e, x)} />
                          <span className={`min-w-0 flex-1 truncate font-semibold ${done ? 'line-through' : ''}`}>{x.name}</span>
                          {x.quantity && <span className="shrink-0 text-sm font-semibold text-muted">{x.quantity}</span>}
                        </div>
                      </ListRow>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          </section>
        )}

        {hiddenKeys.length > 0 && (
          <button className="glass-btn w-full" onClick={() => commit((d) => restoreLines(d, hiddenKeys))}>
            <RotateCcw size={16} />{tp(hiddenKeys.length, '{n} articolo eliminato · Ripristina', '{n} articoli eliminati · Ripristina', { n: hiddenKeys.length })}
          </button>
        )}

        {progress.total > 0 && (
          <ConfirmButton className="w-full" label={<><RotateCcw size={16} />{t('Nuova spesa · resetta spunte')}</>} confirmLabel={t('Tocca ancora: azzera le spunte e gli extra presi')}
            onConfirm={() => commit(resetShopping)} />
        )}
      </div>

      <Fab label={t('Aggiungi voce extra')} onClick={() => setExtraOpen(true)} />
      <ExtraSheet open={extraOpen} onClose={() => setExtraOpen(false)} />
      </>}
    </>
  )
}

/** «Preso»: un tondo come la categoria nelle Transazioni di Money Duo; a riposo un carrello con un check in trasparenza, da preso il check pieno. */
function CheckBubble({ checked, label, onClick }: { checked: boolean; label: string; onClick: (e: React.MouseEvent) => void }) {
  return (
    <motion.button whileTap={{ scale: 0.85 }} onClick={onClick} role="checkbox" aria-checked={checked} aria-label={label}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${checked ? 'bg-brand text-onbrand' : 'bg-brand/15 text-brand'}`}>
      {checked ? <Check size={20} strokeWidth={3} /> : (
        <span className="relative block h-5 w-5 opacity-50" aria-hidden>
          <ShoppingCart size={20} strokeWidth={2} />
          <Check size={9} strokeWidth={4} className="absolute left-[8px] top-[3.5px]" />
        </span>
      )}
    </motion.button>
  )
}

const ACTION_W = 72

/**
 * Riga con azione nascosta, come nelle Transazioni di Money Duo: scorrendola verso sinistra compare «Elimina».
 * Il trascinamento non parte dal campo della quantità. Con il mouse il cestino compare al passaggio e con il focus.
 */
function ListRow({ children, label, onDelete }: { children: React.ReactNode; label: string; onDelete: () => void }) {
  const [offset, setOffset] = useState(0)
  const [drag, setDrag] = useState(false)
  const g = useRef({ id: -1, sx: 0, sy: 0, base: 0, mode: '' as '' | 'h' | 'v' })
  const root = useRef<HTMLDivElement>(null)
  const opened = offset < 0
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (opened || drag) { setShow(true); return }
    const id = setTimeout(() => setShow(false), 250)
    return () => clearTimeout(id)
  }, [opened, drag])
  useEffect(() => {
    if (!opened) return
    const away = (e: PointerEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOffset(0) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [opened])

  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('input') || (e.pointerType === 'mouse' && e.button !== 0)) return
    g.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, base: offset, mode: '' }
  }
  const move = (e: React.PointerEvent) => {
    const s = g.current
    if (e.pointerId !== s.id || s.mode === 'v') return
    const dx = e.clientX - s.sx, dy = e.clientY - s.sy
    if (!s.mode) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      s.mode = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'h' : 'v'
      if (s.mode === 'h') { e.currentTarget.setPointerCapture(e.pointerId); setDrag(true) }
      return
    }
    setOffset(Math.max(-ACTION_W, Math.min(0, s.base + dx)))
  }
  const up = (e: React.PointerEvent) => {
    const s = g.current
    if (e.pointerId !== s.id) return
    if (s.mode === 'h') { setDrag(false); setOffset((o) => (o < -ACTION_W / 2 ? -ACTION_W : 0)) }
    s.id = -1
  }

  return (
    <div ref={root} className="group relative overflow-hidden">
      {show && (
        <div className="absolute inset-y-0 right-0 flex" style={{ width: ACTION_W }}>
          <button className="flex w-full flex-col items-center justify-center gap-1 bg-exp text-[11px] font-semibold text-onbrand" aria-label={label} onClick={() => { setOffset(0); onDelete() }}>
            <Trash2 size={18} />{t('Elimina')}
          </button>
        </div>
      )}
      <div className="relative touch-pan-y bg-surface" style={{ transform: `translateX(${offset}px)`, transition: drag ? 'none' : 'transform .2s ease-out' }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {children}
        <button type="button" aria-label={label} onClick={onDelete}
          className="absolute right-1 top-1 hidden h-6 w-6 items-center justify-center rounded-full bg-exp text-onbrand opacity-0 shadow transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:flex">
          <Trash2 size={12} />
        </button>
      </div>
    </div>
  )
}

function ExtraSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { commit } = useStore()
  const [name, setName] = useState('')
  const [qty, setQty] = useState('')
  const save = () => {
    if (!name.trim()) return
    commit((d) => addExtra(d, name, qty))
    setName(''); setQty(''); onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title={t('Voce extra')}
      footer={<button className="glass-btn btn-primary w-full !py-3.5" disabled={!name.trim()} onClick={save}><Plus size={16} />{t('Aggiungi alla spesa')}</button>}>
      <p className="text-sm text-muted">{t('Articoli non legati alla dieta (es. carta forno, detersivo).')}</p>
      <label className="label">{t('Nome')}</label>
      <input className="field" value={name} autoFocus placeholder={t('Carta forno')} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
      <label className="label">{t('Quantità (facoltativa)')}</label>
      <input className="field" value={qty} placeholder={t('2 rotoli')} onChange={(e) => setQty(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
    </Sheet>
  )
}
