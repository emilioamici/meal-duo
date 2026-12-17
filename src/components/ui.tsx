import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { ChevronDown, X } from 'lucide-react'
import type { Member } from '../types'
import { t } from '../i18n'
import { MascotImg, type Mascot } from './Mascots'

/* ---------- Avatar (colore scelto dall'utente: eccezione hex ammessa, §0.2) ---------- */
export function Avatar({ member, size = 28 }: { member?: Pick<Member, 'name' | 'color'>; size?: number }) {
  return (
    <span aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white shadow-inner"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(135deg, ${member?.color ?? '#cbd5e1'}, ${member?.color ?? '#cbd5e1'}aa)` }}
    >
      {(member?.name ?? '?').trim().charAt(0).toUpperCase()}
    </span>
  )
}

/* ---------- Barra di progresso ---------- */
export function CleanBar({ pct, height = 8 }: { pct: number; height?: number }) {
  const hue = Math.round((Math.max(0, Math.min(100, pct)) / 100) * 140)
  return (
    <div className="bg-fill w-full overflow-hidden rounded-full" style={{ height }}>
      <motion.div className="h-full rounded-full" initial={false}
        animate={{ width: `${pct}%`, backgroundColor: `hsl(${hue} 58% 48%)` }}
        transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
    </div>
  )
}

/* ---------- Controllo segmentato (iOS 26): binario a capsula grigio, cursore a capsula che scivola con una molla ---------- */
export function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const lid = `seg-${options.map((x) => x.id).join('-')}`
  return (
    <div className="bg-fill relative flex rounded-full p-[3px]">
      {options.map((o) => (
        <button key={o.id} type="button" onClick={() => onChange(o.id)}
          className="relative min-h-[32px] flex-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[14px] font-medium transition-transform active:scale-[0.97]">
          {value === o.id && (
            <motion.span layoutId={lid} className="absolute inset-0 rounded-full bg-[rgb(var(--thumb))] shadow-[0_3px_8px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.04)]"
              transition={{ type: 'spring', stiffness: 500, damping: 34 }} />
          )}
          <span className={`relative ${value === o.id ? 'font-semibold' : ''}`}>{o.label}</span>
        </button>
      ))}
    </div>
  )
}

/* ---------- Intestazione con titolo grande (Large Title 34 pt) e pulsanti di vetro a destra; scorre con il contenuto ---------- */
export function PageHeader({ title, subtitle, left, right }: { title: string; subtitle?: string; left?: ReactNode; right?: ReactNode }) {
  // come nelle app di sistema: i pulsanti stanno nella barra in alto, il titolo grande sulla riga sotto, allineato a sinistra
  return (
    <header className="pb-3">
      <div className="flex min-h-[44px] items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">{left}</div>
        <div className="flex shrink-0 items-center gap-2">{right}</div>
      </div>
      <h1 className="mt-1 truncate text-3xl font-bold tracking-[0.01em]">{title}</h1>
      {subtitle && <p className="text-[15px] text-muted first-letter:uppercase">{subtitle}</p>}
    </header>
  )
}

/* ---------- Interruttore (iOS 26): binario a capsula 64×28, pomello a capsula che mentre lo tieni premuto diventa Liquid Glass ---------- */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  const [held, setHeld] = useState(false)
  const release = () => setHeld(false)
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      onPointerDown={() => setHeld(true)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
      className={`relative h-7 w-16 shrink-0 rounded-full transition-colors duration-300 ${checked ? 'bg-brand' : 'bg-[rgb(var(--fill-strong))]'}`}>
      <motion.span className={`absolute top-0.5 h-6 w-[39px] rounded-full ${held ? 'btn-glass !bg-white/30' : 'bg-white shadow-[0_3px_8px_rgb(0_0_0/0.15),0_1px_1px_rgb(0_0_0/0.16)]'}`}
        initial={false} animate={{ x: checked ? 23 : 2, scale: held ? 1.3 : 1 }} transition={{ type: 'spring', stiffness: 600, damping: 32 }} />
    </button>
  )
}

/* ---------- Accordion (stato ricordato in localStorage) ---------- */
export function Accordion({ id, title, icon, summary, defaultOpen = false, mascot, children }: { id: string; title: string; icon: ReactNode; summary?: string; defaultOpen?: boolean; mascot?: Mascot; children: ReactNode }) {
  const key = `mealduo:acc:${id}`
  const [open, setOpen] = useState<boolean>(() => {
    try { const v = localStorage.getItem(key); return v === null ? defaultOpen : v === '1' } catch { return defaultOpen }
  })
  const toggle = () => { setOpen(!open); try { localStorage.setItem(key, open ? '0' : '1') } catch { /* ignore */ } }
  return (
    <section className="card overflow-hidden" data-open={open || undefined}>
      <button type="button" onClick={toggle} aria-expanded={open} className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left active:bg-line/30">
        <span className="text-brand">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{title}</span>
          {summary && !open && <span className="block truncate text-[13px] text-muted">{summary}</span>}
        </span>
        {mascot && <MascotImg kind={mascot} className="h-9 w-auto shrink-0" />}
        <ChevronDown size={18} strokeWidth={2.4} className={`shrink-0 text-muted/70 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="border-t border-line/60 p-4">{children}</div>}
    </section>
  )
}

/* ---------- Foglio (iOS 26): Liquid Glass staccato dai bordi dello schermo, angoli concentrici con quelli del telefono,
 * maniglia in alto, «Chiudi» a sinistra e titolo al centro; sotto, il contenuto attenuato (non sfocato) ---------- */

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

/**
 * Foglio ancorato in basso (centrato su desktop), in un portal su `document.body`: nessun antenato con transform/overflow.
 * Con il foglio aperto la pagina sotto non scorre; con la tastiera aperta il foglio si alza e si accorcia per restare visibile.
 * L'azione principale va in `footer` (resta sempre a portata di pollice, fuori dall'area che scorre).
 */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const controls = useDragControls()
  const kb = useKeyboard(open)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [open, onClose])
  if (typeof document === 'undefined') return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center px-2 md:items-center md:p-6" style={{ paddingBottom: kb.inset ? kb.inset + 8 : 'max(env(safe-area-inset-bottom), 8px)' }}>
          <motion.div className="absolute inset-0 bg-[rgb(var(--scrim))]"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog" aria-modal="true" aria-label={title}
            className="glass-strong relative z-10 flex w-full max-w-md flex-col overflow-hidden rounded-[38px] md:max-w-lg md:rounded-[34px]"
            style={{ maxHeight: kb.height ? `min(92dvh, ${kb.height - 20}px)` : 'calc(100dvh - env(safe-area-inset-top) - 24px)' }}
            initial={{ y: 80, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            drag="y" dragControls={controls} dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => { if (i.offset.y > 120 || i.velocity.y > 600) onClose() }}>
            <div className="flex shrink-0 cursor-grab touch-none justify-center pb-0.5 pt-[7px] md:pt-3" onPointerDown={(e) => controls.start(e)}>
              <div className="h-[5px] w-9 rounded-full bg-muted/40 md:hidden" />
            </div>
            <div className="grid shrink-0 grid-cols-[44px_1fr_44px] items-center gap-2 px-4 pb-2 pt-1">
              <button onClick={onClose} className="btn btn-glass !h-11 !min-h-0 !w-11 !p-0" aria-label={t('Chiudi')}><X size={20} strokeWidth={2.4} /></button>
              <h2 className="truncate text-center text-base font-semibold">{title}</h2>
            </div>
            <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 ${footer ? 'pb-3' : 'pb-6'}`}>{children}</div>
            {footer && <div className="shrink-0 px-5 pb-5 pt-2">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/* ---------- Pulsante a due tocchi per azioni distruttive ---------- */
export function ConfirmButton({ label, confirmLabel, onConfirm, className = '' }: { label: ReactNode; confirmLabel?: string; onConfirm: () => void; className?: string }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = window.setTimeout(() => setArmed(false), 3500)
    return () => window.clearTimeout(t)
  }, [armed])
  return (
    <button type="button" className={`btn btn-danger ${className}`} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>
      {armed ? (confirmLabel ?? t('Tocca ancora per confermare')) : label}
    </button>
  )
}

export function EmptyCard({ mascot, title, text }: { mascot: ReactNode; title: string; text: string }) {
  return (
    <div className="card px-4 py-8 text-center">
      {mascot}
      <p className="mt-2 text-lg font-semibold">{title}</p>
      <p className="mx-auto mt-0.5 max-w-[16rem] text-sm text-muted">{text}</p>
    </div>
  )
}
