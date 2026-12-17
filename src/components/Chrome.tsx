import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, CalendarDays, Cloud, CloudAlert, CloudOff, HousePlus, Loader2, Plus, RefreshCw, Settings, ShoppingBasket, Star, UtensilsCrossed } from 'lucide-react'
import type { ComponentType } from 'react'
import { useStore } from '../state/store'
import { engine, type SyncStatus } from '../sync/engine'
import { useUi, type Tab } from '../state/ui'
import { useOverlay } from '../state/overlay'
import { MascotImg } from './Mascots'
import { t } from '../i18n'

/* ---------- Sfondo colorato fisso: il vetro e i materiali lo lasciano intravedere ---------- */
export function Background() {
  return <div aria-hidden className="wallpaper pointer-events-none fixed inset-0 -z-10" />
}

/* ---------- Barra delle schede in Liquid Glass: capsula che galleggia sopra il contenuto, lente sulla scheda attiva ---------- */
const TABS: { id: Tab; label: string; icon: ComponentType<{ size?: number; strokeWidth?: number }> }[] = [
  { id: 'today', label: 'Oggi', icon: UtensilsCrossed },
  { id: 'week', label: 'Settimana', icon: CalendarDays },
  { id: 'shop', label: 'Spesa', icon: ShoppingBasket },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
]

/** Distanza della barra dal fondo: dentro l'area dell'indicatore Home, come la barra di sistema. */
const NAV_BOTTOM = 'max(calc(env(safe-area-inset-bottom) - 8px), 14px)'

/** Pallino rosso con testo bianco (HIG: i badge si riservano alle informazioni importanti). */
function Badge({ n, className = '' }: { n: number; className?: string }) {
  return <span className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-badge px-1 text-[11px] font-semibold tabular-nums text-white ${className || 'absolute -right-3 -top-1.5'}`}>{n > 99 ? '99+' : n}</span>
}

/** Barra in basso (telefono): su tablet e PC la sostituisce la barra laterale. */
export function BottomNav({ shopBadge }: { shopBadge: number }) {
  const { tab, setTab } = useUi()
  return (
    <nav className="glass absolute inset-x-5 z-40 flex items-center justify-between rounded-full p-1 md:hidden"
      style={{ bottom: NAV_BOTTOM }} aria-label={t('Navigazione principale')}>
      {TABS.map(({ id, label, icon: Icon }) => {
        const active = tab === id
        return (
          <button key={id} onClick={() => setTab(id)} aria-label={t(label)} aria-current={active ? 'page' : undefined}
            className="relative flex flex-1 flex-col items-center gap-0.5 rounded-full pb-1.5 pt-2 transition-transform duration-300 active:scale-[1.06]">
            {active && (
              <motion.span layoutId="nav-drop" className="glass-active absolute inset-0 rounded-full"
                transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.9 }} />
            )}
            <span className={`relative ${active ? 'text-brand' : 'text-ink'}`}>
              <Icon size={24} strokeWidth={active ? 2.4 : 2} />
              {id === 'shop' && shopBadge > 0 && <Badge n={shopBadge} />}
            </span>
            <span className={`relative text-[10px] font-semibold ${active ? 'text-brand' : 'text-ink'}`}>{t(label)}</span>
          </button>
        )
      })}
    </nav>
  )
}

/* ---------- Barra laterale (tablet e PC, da 768 px) in Liquid Glass, staccata dai bordi della finestra; a 1024 px più larga con il titolo ---------- */
export function SideNav({ shopBadge }: { shopBadge: number }) {
  const { tab, setTab } = useUi()
  return (
    <aside className="glass relative my-3 ml-3 hidden shrink-0 flex-col rounded-[28px] md:flex md:w-24 lg:w-64">
      <div className="flex items-center justify-center gap-3 px-3 pb-3 pt-6 lg:justify-start lg:px-6">
        <MascotImg kind="mochi" className="h-10 w-auto shrink-0" />
        <span className="hidden text-xl font-bold tracking-tight lg:block">Meal <span className="text-brand">Duo</span></span>
      </div>
      <nav className="flex flex-1 flex-col gap-1.5 p-3 lg:px-4" aria-label={t('Navigazione principale')}>
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id
          return (
            <button key={id} onClick={() => setTab(id)} aria-current={active ? 'page' : undefined} aria-label={t(label)} title={t(label)}
              className="relative flex flex-col items-center gap-1 rounded-2xl px-2 py-3 text-center transition hover:bg-line/30 active:scale-[0.97] lg:flex-row lg:gap-3 lg:rounded-full lg:px-4 lg:py-2.5 lg:text-left">
              {active && <motion.span layoutId="side-nav-active" className="glass-active absolute inset-0 rounded-2xl lg:rounded-full" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />}
              <span className={`relative ${active ? 'text-brand' : 'text-ink'}`}>
                <Icon size={22} strokeWidth={active ? 2.4 : 2} />
                {id === 'shop' && shopBadge > 0 && <Badge n={shopBadge} className="absolute -right-3 -top-1.5 lg:hidden" />}
              </span>
              <span className={`relative text-[11px] font-semibold lg:text-[15px] ${active ? 'text-brand' : 'text-ink'}`}>{t(label)}</span>
              {id === 'shop' && shopBadge > 0 && <Badge n={shopBadge} className="relative ml-auto hidden lg:flex" />}
            </button>
          )
        })}
      </nav>
    </aside>
  )
}

/* ---------- FAB: pulsante di vetro colorato con l'accento (l'unica azione principale della schermata), portal su #shell-overlay ---------- */
export function Fab({ onClick, label, icon }: { onClick: () => void; label: string; icon?: React.ReactNode }) {
  const host = useOverlay().overlay
  if (!host) return null
  return createPortal(
    <motion.button whileTap={{ scale: 1.1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }} onClick={onClick} aria-label={label}
      className="btn btn-glass glass-tint pointer-events-auto absolute right-5 !min-h-0 !h-14 !w-14 !p-0 max-md:bottom-[calc(max(env(safe-area-inset-bottom)-8px,14px)+76px)] md:bottom-8 md:right-8">
      {icon ?? <Plus size={26} strokeWidth={2.6} />}
    </motion.button>,
    host,
  )
}

/* ---------- Pillola di stato sync + campanella (header) ---------- */
const SYNC_UI: Record<SyncStatus, { label: string; cls: string; icon: ComponentType<{ size?: number; className?: string }> }> = {
  off: { label: 'Locale', cls: 'text-muted', icon: HousePlus },
  pending: { label: 'Da inviare', cls: 'text-brand', icon: RefreshCw },
  syncing: { label: 'Sync…', cls: 'text-brand', icon: Loader2 },
  synced: { label: 'Sincronizzato', cls: 'text-inc', icon: Cloud },
  offline: { label: 'Offline', cls: 'text-muted', icon: CloudOff },
  error: { label: 'Errore', cls: 'text-exp', icon: CloudAlert },
  auth: { label: 'Accedi', cls: 'text-brand', icon: CloudAlert },
}

export function SyncPill() {
  const { sync } = useStore()
  const { setConnectOpen, showToast } = useUi()
  const s = SYNC_UI[sync.status]
  const Icon = s.icon
  const onClick = () => {
    if (!sync.fileId) return setConnectOpen(true)
    if (sync.status === 'auth') return void engine.signIn().catch((e: Error) => showToast(e.message))
    void engine.syncNow()
  }
  return (
    <button onClick={onClick} className={`btn btn-glass !min-h-[38px] !px-3.5 !py-1.5 !text-[13px] ${s.cls}`} aria-label={t(sync.fileId ? 'Sincronizzazione: {s}. Tocca per sincronizzare' : 'Sincronizzazione: {s}. Tocca per collegare Google Drive', { s: t(s.label) })}>
      <Icon size={15} className={sync.status === 'syncing' ? 'animate-spin' : ''} />
      <span>{t(s.label)}</span>
    </button>
  )
}

export function NotificationBell() {
  const { unread, setCenterOpen } = useStore()
  return (
    <button className="btn btn-glass !h-[38px] !min-h-0 !w-[38px] !p-0" aria-label={unread ? t('Notifiche ({n} non lette)', { n: unread }) : t('Notifiche')} onClick={() => setCenterOpen(true)}>
      <Bell size={17} />
      {unread > 0 && <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-badge px-1 text-[11px] font-semibold text-white">{unread > 9 ? '9+' : unread}</span>}
    </button>
  )
}

/** Azioni a destra dell'header di ogni schermata. */
export function HeaderActions() {
  return <><SyncPill /><NotificationBell /></>
}

/* ---------- Toast ---------- */
export function Toast() {
  const { toast } = useUi()
  return (
    <AnimatePresence>
      {toast && (
        <div key={toast} className="pointer-events-none absolute inset-x-4 top-3 z-[70] flex justify-center" style={{ marginTop: 'env(safe-area-inset-top)' }}>
          {/* avviso in capsula di vetro, come i messaggi di sistema in alto */}
          <motion.div role="status" className="glass-strong relative max-w-md rounded-[26px] px-5 py-3 text-center text-[15px] font-semibold"
            initial={{ opacity: 0, y: -24, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -16, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}>
            {toast}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

/* ---------- Celebrazione (coriandoli a stella dal punto del tocco, §3.3) ---------- */
const CONFETTI = ['#d9772b', '#e6bb78', '#c0283f', '#2a6b99', '#23764b']
export function Celebration() {
  const { celebration } = useUi()
  return (
    <AnimatePresence>
      {celebration && (
        <div key={celebration.key} className="pointer-events-none fixed inset-0 z-[80]">
          {Array.from({ length: 16 }, (_, i) => {
            const a = (i / 16) * Math.PI * 2 + (i % 3) * 0.3
            const r = 50 + ((i * 37) % 90)
            return (
              <motion.span key={i} className="absolute" style={{ left: celebration.x, top: celebration.y, color: CONFETTI[i % CONFETTI.length] }}
                initial={{ x: 0, y: 0, opacity: 1, scale: 0.4, rotate: 0 }}
                animate={{ x: Math.cos(a) * r, y: Math.sin(a) * r, opacity: 0, scale: 1, rotate: 180 + i * 20 }}
                transition={{ duration: 0.9, ease: 'easeOut' }}>
                <Star size={14} className="fill-current" />
              </motion.span>
            )
          })}
          <motion.div className="absolute -translate-x-1/2 rounded-full bg-brand px-3 py-1 text-sm font-bold text-onbrand"
            style={{ left: celebration.x, top: celebration.y }}
            initial={{ y: 0, opacity: 1 }} animate={{ y: -70, opacity: 0 }} transition={{ duration: 1.1 }}>
            {celebration.label}
          </motion.div>
          <motion.div className="absolute -translate-x-1/2" style={{ left: celebration.x, top: celebration.y - 40 }}
            initial={{ y: 0, opacity: 1, scale: 0.6 }} animate={{ y: -90, opacity: 0, scale: 1 }} transition={{ duration: 1.1 }}>
            <MascotImg kind={celebration.mascot} className="h-20 w-auto -translate-y-full" />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
