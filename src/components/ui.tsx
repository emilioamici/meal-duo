import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { ArrowBack, Check, Close, ErrorIcon, ExpandMore, Search } from './icons'
import type { Member } from '../types'
import { t } from '../i18n'
import { ACCELERATE, DECELERATE, EMPHASIZED, SPATIAL } from '../lib/motion'
import { EXPANDED, MEDIUM, useMedia } from '../state/media'
import { useOverlay } from '../state/overlay'
import { MascotImg, type Mascot } from './Mascots'

/* ---------- Avatar (colore scelto dall'utente: eccezione hex ammessa, §0.2) ---------- */
/** Testo bianco o nero, quello che contrasta di più con il colore del membro (WCAG). */
export function onColor(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.05 ? '#ffffff' : '#000000'
}

export function Avatar({ member, size = 28 }: { member?: Pick<Member, 'name' | 'color'>; size?: number }) {
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-full font-medium ${member?.color ? '' : 'bg-surface-container-highest text-on-surface-variant'}`}
      style={{ width: size, height: size, fontSize: size * 0.46, ...(member?.color ? { background: member.color, color: onColor(member.color) } : {}) }}>
      {(member?.name ?? '?').trim().charAt(0).toUpperCase()}
    </span>
  )
}

/** Pallino con il colore del membro, nei chip in cui si scelgono più persone. */
export const MemberDot = ({ member }: { member: Pick<Member, 'color'> }) => <span aria-hidden className="mx-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: member.color }} />

/* ---------- Indicatori di avanzamento: lineare (con spazio e punto finale) e circolare ---------- */
export function LinearProgress({ value, total, label, className = '' }: { value: number; total: number; label: string; className?: string }) {
  const pct = total > 0 ? Math.min(100, (value / total) * 100) : 0
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={total} className={`flex h-1 items-stretch ${pct > 0 && pct < 100 ? 'gap-1' : ''} ${className}`}>
      <motion.span className="rounded-full bg-primary" initial={false} animate={{ width: `${pct}%` }} transition={SPATIAL} />
      <span className="relative min-w-0 flex-1 rounded-full bg-outline-variant">{pct < 100 && <span className="absolute right-0 top-0 h-1 w-1 rounded-full bg-primary" />}</span>
    </div>
  )
}

export function Spinner({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden className={`spinner shrink-0 ${className}`}>
      <circle cx="24" cy="24" r="20" pathLength={100} fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    </svg>
  )
}

/* ---------- Connected button group (M3 Expressive, al posto del segmented button): la scelta attiva diventa una capsula piena ---------- */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="flex w-full" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" onClick={() => onChange(o.id)} aria-pressed={value === o.id} data-on={value === o.id} className="group-btn state">
          {value === o.id && <Check size={18} />}<span className="truncate">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

/* ---------- Chip: filter (con la spunta quando è attivo), input e assist ---------- */
export function Chip({ selected, leading, trailing, className = '', children, ...rest }: { selected?: boolean; leading?: ReactNode; trailing?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" data-on={selected || undefined} aria-pressed={rest.role || selected === undefined ? undefined : selected} {...rest}
      className={`chip state ${leading || selected ? '!pl-2' : ''} ${trailing ? '!pr-2' : ''} ${className}`}>
      {leading ?? (selected ? <Check size={18} /> : null)}{children}{trailing}
    </button>
  )
}

/* ---------- Top app bar, come in Money Duo: i due gattini a sinistra (segno distintivo delle app Duo, in ogni schermata) e le azioni a destra;
 * sotto, nel contenuto, il titolo grande della schermata (`title`) o quello che lo sostituisce (`children`) ---------- */
export function PageHeader({ title, onBack, right, children }: { title?: string; onBack?: () => void; right?: ReactNode; children?: ReactNode }) {
  const host = useOverlay().appbar
  return (
    <>
      {host && createPortal(
        <header className="flex min-h-[64px] items-center gap-1 px-4 py-2 md:px-6">
          {onBack && <button type="button" className="icon-btn state -ml-2 md:hidden" aria-label={t('Indietro')} onClick={onBack}><ArrowBack /></button>}
          <MascotImg kind="pair" className="h-12 w-auto shrink-0" />
          <div className="ml-auto flex shrink-0 items-center gap-1">{right}</div>
        </header>,
        host,
      )}
      {title && <h1 className="mb-3 flex min-h-[48px] items-center text-headline-medium font-semibold">{title}</h1>}
      {children}
    </>
  )
}

/* ---------- Switch ---------- */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className="switch">
      <span className="switch-thumb"><Check size={16} className="relative" /></span>
    </button>
  )
}

/* ---------- Campi di testo «outlined»: etichetta che sale sul bordo, testo di aiuto o errore sotto ---------- */
interface FieldBase { label?: string; help?: ReactNode; error?: ReactNode; leading?: ReactNode; trailing?: ReactNode; className?: string; search?: boolean }

function Field({ id, label, help, error, leading, trailing, className = '', search, float, children }: FieldBase & { id: string; float?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${label ? 'pt-1.5' : ''} ${className}`}>
      <div className={`tf ${search ? 'tf-search' : ''}`} data-nolabel={label ? undefined : ''} data-leading={leading ? '' : undefined} data-float={float ? '' : undefined} data-error={error ? '' : undefined}>
        {leading && <span className="pointer-events-none absolute left-4 top-4 text-on-surface-variant">{leading}</span>}
        {children}
        {label && <label htmlFor={id} className="tf-label">{label}</label>}
        {trailing && <span className="relative flex shrink-0 items-center pr-1">{trailing}</span>}
        {!search && <fieldset aria-hidden className="tf-outline">{label && <legend data-label={label} />}</fieldset>}
      </div>
      {(error || help) && <p id={`${id}-help`} className={`tf-help ${error ? '!text-error' : ''}`}>{error || help}</p>}
    </div>
  )
}

const split = <P extends FieldBase>({ label, help, error, leading, trailing, className, search, ...rest }: P) => ({ field: { label, help, error, leading, trailing, className, search }, rest })

export function TextField(props: FieldBase & { inputClassName?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'className'>) {
  const auto = useId()
  const { field, rest: { inputClassName = '', ...rest } } = split(props)
  const id = rest.id ?? auto
  return (
    <Field id={id} {...field} leading={field.leading ?? (field.search ? <Search /> : undefined)} float={['date', 'time'].includes(rest.type ?? '')}>
      <input {...rest} id={id} placeholder={rest.placeholder ?? ' '} aria-invalid={field.error ? true : undefined} aria-describedby={field.error || field.help ? `${id}-help` : undefined} className={`tf-input ${inputClassName}`} />
    </Field>
  )
}

export function TextArea(props: FieldBase & { inputClassName?: string } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'>) {
  const auto = useId()
  const { field, rest: { inputClassName = '', ...rest } } = split(props)
  return <Field id={auto} {...field}><textarea {...rest} id={auto} placeholder={rest.placeholder ?? ' '} className={`tf-input ${inputClassName}`} /></Field>
}

export function SelectField({ children, ...props }: FieldBase & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className'>) {
  const auto = useId()
  const { field, rest } = split(props)
  return (
    <Field id={auto} {...field} float>
      <select {...rest} id={auto} className="tf-input">{children}</select>
      <ExpandMore className="pointer-events-none absolute right-3 top-4 text-on-surface-variant" />
    </Field>
  )
}

/** Riga con etichetta e checkbox: si tocca tutta. */
export function CheckRow({ label, checked, onChange, ...rest }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; 'aria-label'?: string }) {
  return (
    <label className="flex min-h-[48px] cursor-pointer items-center gap-4 pl-3 text-body-large">
      <input type="checkbox" className="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} {...rest} />
      <span className="min-w-0 flex-1">{label}</span>
    </label>
  )
}

/* ---------- Avviso di errore dentro schede e fogli ---------- */
export function ErrorNote({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p role="alert" className={`note-error flex items-start gap-2 ${className}`}><ErrorIcon size={20} /><span className="min-w-0"><span className="font-medium">{t('Errore:')} </span>{children}</span></p>
}

/* ---------- Scheda che si espande (stato ricordato in localStorage) ---------- */
export function Accordion({ id, title, icon, summary, defaultOpen = false, mascot, reveal = false, onReveal, children }: { id: string; title: string; icon: ReactNode; summary?: string; defaultOpen?: boolean; mascot?: Mascot; /** richiesta di aprirla e portarla in vista (da un'altra schermata) */ reveal?: boolean; onReveal?: () => void; children: ReactNode }) {
  const root = useRef<HTMLElement>(null)
  const key = `mealduo:acc:${id}`
  const [open, setOpen] = useState<boolean>(() => {
    try { const v = localStorage.getItem(key); return v === null ? defaultOpen : v === '1' } catch { return defaultOpen }
  })
  const toggle = () => { setOpen(!open); try { localStorage.setItem(key, open ? '0' : '1') } catch { /* ignore */ } }
  useEffect(() => {
    if (!reveal) return
    setOpen(true)
    const id = setTimeout(() => { root.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); onReveal?.() }, 350) // dopo l'apertura
    return () => clearTimeout(id)
  }, [reveal]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section ref={root} className="card card-filled overflow-hidden" data-open={open || undefined}>
      <button type="button" onClick={toggle} aria-expanded={open} className="state flex min-h-[72px] w-full items-center gap-4 px-4 py-2 text-left">
        <span className="text-primary">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-title-medium">{title}</span>
          {summary && !open && <span className="block truncate text-body-small text-on-surface-variant">{summary}</span>}
        </span>
        {mascot && <MascotImg kind={mascot} className="h-10 w-auto shrink-0" />}
        <ExpandMore className={`text-on-surface-variant transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EMPHASIZED }}>
            <div className="border-t border-outline-variant p-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

/* ---------- Fogli e dialog ---------- */

/**
 * Spazio occupato dalla tastiera, dal visual viewport (iOS e Android): serve a tenere il foglio SOPRA la tastiera.
 * Su iOS la tastiera non ridimensiona il layout viewport: senza questo il foglio, ancorato in basso, resta coperto.
 */
function useKeyboard(active: boolean): { inset: number; height: number } {
  const [k, setK] = useState({ inset: 0, height: 0 })
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null
    if (!active || !vv) return
    const update = () => setK({ inset: Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)), height: Math.round(vv.height) })
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); setK({ inset: 0, height: 0 }) }
  }, [active])
  return k
}

const stack: symbol[] = [] // pannelli aperti, l'ultimo è in primo piano: solo lui risponde a Esc e trattiene il Tab
const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled):not([type="file"]), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]'

/** Pannello modale: Esc lo chiude, la pagina sotto non scorre, il focus entra, resta dentro e alla fine torna dov'era. */
function useModal(open: boolean, onClose: () => void) {
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const me = Symbol('modale')
    stack.push(me)
    const before = document.activeElement as HTMLElement | null
    const inside = panel.current?.contains(before) ?? false // un campo con autoFocus ha già preso il focus
    if (!inside) panel.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== me) return
      if (e.key === 'Escape') return close.current()
      if (e.key !== 'Tab' || !panel.current) return
      const all = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null)
      if (all.length === 0) return e.preventDefault()
      const at = document.activeElement
      const out = !panel.current.contains(at) || at === panel.current
      if (e.shiftKey ? out || at === all[0] : at === all[all.length - 1] || !panel.current.contains(at)) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus() }
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      stack.splice(stack.indexOf(me), 1)
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
      if (!inside && before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [open])
  return panel
}

const Scrim = ({ onClick }: { onClick: () => void }) => (
  <motion.div className="absolute inset-0 bg-scrim" initial={{ opacity: 0 }} animate={{ opacity: 0.32 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={onClick} />
)

/** `label` è il testo del pulsante, `name` il nome completo per chi usa un lettore di schermo (deve contenere `label`). */
export interface SheetAction { label: string; name?: string; onClick: () => void; disabled?: boolean }

/**
 * Pannello di lavoro, in un portal su `document.body` (nessun antenato con transform/overflow):
 *  · telefono → bottom sheet, che si chiude anche trascinandolo in basso e con la tastiera aperta si alza e si accorcia;
 *  · da 600 px → dialog centrato con le azioni a destra; con `side`, da 840 px → side sheet sul bordo destro.
 * Nei moduli l'azione principale è `action`: come in Money Duo sta in alto a destra, con la ✕ a sinistra. Negli altri fogli va in `footer`
 * con la classe `sheet-action`. In entrambi i casi resta sempre visibile, fuori dall'area che scorre.
 */
export function Sheet({ open, onClose, title, children, footer, action, side = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; action?: SheetAction; side?: boolean }) {
  const controls = useDragControls()
  const kb = useKeyboard(open)
  const panel = useModal(open, onClose)
  const medium = useMedia(MEDIUM), expanded = useMedia(EXPANDED)
  const kind = side && expanded ? 'side' : medium ? 'dialog' : 'bottom'
  if (typeof document === 'undefined') return null
  const look = {
    bottom: 'max-h-full w-full max-w-[640px] rounded-t-xl bg-surface-container-low shadow-1',
    dialog: 'w-full max-w-[560px] rounded-xl bg-surface-container-high shadow-3',
    side: 'h-full w-[400px] rounded-l-lg bg-surface-container-low shadow-1',
  }[kind]
  const anim = {
    bottom: { initial: { y: '100%' }, animate: { y: 0 }, exit: { y: '100%', transition: { duration: 0.2, ease: ACCELERATE } } },
    dialog: { initial: { y: -24, opacity: 0, scale: 0.94 }, animate: { y: 0, opacity: 1, scale: 1 }, exit: { opacity: 0, scale: 0.97, transition: { duration: 0.15, ease: ACCELERATE } } },
    side: { initial: { x: '100%' }, animate: { x: 0 }, exit: { x: '100%', transition: { duration: 0.2, ease: ACCELERATE } } },
  }[kind]
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={`fixed inset-0 z-50 flex ${{ bottom: 'items-end justify-center', dialog: 'items-center justify-center p-6', side: 'justify-end' }[kind]}`}
          style={{ paddingBottom: kb.inset || undefined, paddingTop: kind === 'bottom' ? 'calc(env(safe-area-inset-top) + 24px)' : undefined }}>
          <Scrim onClick={onClose} />
          <motion.div key={kind} ref={panel} data-panel tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
            className={`relative z-10 flex flex-col overflow-hidden text-on-surface ${look}`}
            style={kind === 'side' ? undefined : { maxHeight: kb.height ? `min(100%, ${kb.height - 24}px)` : '100%' }}
            {...anim} transition={{ duration: 0.4, ease: DECELERATE }}
            drag={kind === 'bottom' ? 'y' : false} dragControls={controls} dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => { if (i.offset.y > 120 || i.velocity.y > 600) onClose() }}>
            {kind === 'bottom' && (
              <div className="flex h-9 shrink-0 cursor-grab touch-none items-center justify-center" onPointerDown={(e) => controls.start(e)}>
                <div className="h-1 w-8 rounded-full bg-on-surface-variant" />
              </div>
            )}
            {action ? (
              <div className={`flex shrink-0 items-center gap-1 pb-3 pl-3 pr-4 ${kind === 'bottom' ? '' : 'pt-4'}`}>
                <button type="button" onClick={onClose} className="icon-btn state" aria-label={t('Chiudi')}><Close /></button>
                <h2 className="line-clamp-2 min-w-0 flex-1 px-1 text-title-large">{title}</h2>
                <button type="button" className="btn btn-filled state" disabled={action.disabled} aria-label={action.name} onClick={action.onClick}><Check size={18} />{action.label}</button>
              </div>
            ) : <div className={`flex shrink-0 items-center gap-2 pb-2 pl-6 pr-3 ${kind === 'bottom' ? '' : 'pt-4'}`}>
              <h2 className={`min-w-0 flex-1 truncate ${kind === 'dialog' ? 'text-headline-small' : 'text-title-large'}`}>{title}</h2>
              <button type="button" onClick={onClose} className="icon-btn state" aria-label={t('Chiudi')}><Close /></button>
            </div>}
            <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-1 ${footer ? 'pb-4' : 'pb-[calc(env(safe-area-inset-bottom)+24px)]'}`}>{children}</div>
            {footer && <div className={`flex shrink-0 justify-end gap-2 px-6 pt-2 ${kind === 'bottom' && !kb.inset ? 'pb-[calc(env(safe-area-inset-bottom)+16px)]' : 'pb-6'}`}>{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/** Dialog di conferma: domanda, conseguenza e azioni allineate a destra. */
export function ConfirmDialog({ open, onClose, title, text, onConfirm }: { open: boolean; onClose: () => void; title: string; text?: ReactNode; onConfirm: () => void }) {
  const panel = useModal(open, onClose)
  const id = useId()
  if (typeof document === 'undefined') return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-6">
          <Scrim onClick={onClose} />
          <motion.div ref={panel} data-panel tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby={id} aria-describedby={text ? `${id}-t` : undefined}
            className="relative z-10 w-full max-w-[400px] rounded-xl bg-surface-container-high p-6 text-on-surface shadow-3"
            initial={{ y: -24, opacity: 0, scale: 0.94 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15, ease: ACCELERATE } }}
            transition={{ duration: 0.4, ease: DECELERATE }}>
            <h2 id={id} className="text-headline-small">{title}</h2>
            {text && <p id={`${id}-t`} className="mt-4 text-body-medium text-on-surface-variant">{text}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className="btn btn-text state" onClick={onClose}>{t('Annulla')}</button>
              <button type="button" className="btn btn-danger state" onClick={() => { onClose(); onConfirm() }}>{t('Conferma')}</button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/** Pulsante di un'azione da confermare: apre il dialog e agisce solo dopo «Conferma». */
export function ConfirmButton({ label, title, text, onConfirm, className = 'btn btn-danger', ...rest }: { label: ReactNode; title: string; text?: ReactNode; onConfirm: () => void; className?: string; disabled?: boolean; 'aria-label'?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={`state ${className}`} onClick={() => setOpen(true)} {...rest}>{label}</button>
      <ConfirmDialog open={open} onClose={() => setOpen(false)} title={title} text={text} onConfirm={onConfirm} />
    </>
  )
}

export function EmptyCard({ mascot, title, text }: { mascot: ReactNode; title: string; text: string }) {
  return (
    <div className="card card-outlined px-6 py-8 text-center">
      {mascot}
      <p className="mt-4 text-title-large">{title}</p>
      <p className="mx-auto mt-1 max-w-[20rem] text-body-medium text-on-surface-variant">{text}</p>
    </div>
  )
}

/** Riepilogo a tre numeri in cima a Oggi e Spesa. */
export function Stats({ items, children }: { items: { label: string; value: ReactNode }[]; children?: ReactNode }) {
  return (
    <div className="card card-filled p-4">
      <div className="grid grid-cols-3 text-center">
        {items.map((x) => <div key={x.label}><p className="text-label-medium text-on-surface-variant">{x.label}</p><p className="font-rounded text-headline-small tabular-nums">{x.value}</p></div>)}
      </div>
      {children}
    </div>
  )
}
