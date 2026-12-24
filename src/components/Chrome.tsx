import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useState, type ComponentType, type ReactNode } from 'react'
import { Add, AddHome, CalendarMonth, Cloud, CloudAlert, CloudOff, Menu, MenuOpen, Notifications, Restaurant, Settings, ShoppingBasket, Star, Sync, type IconProps } from './icons'
import { useStore } from '../state/store'
import { engine, type SyncStatus } from '../sync/engine'
import { useUi, type Tab } from '../state/ui'
import { useOverlay } from '../state/overlay'
import { EXPANDED, LARGE, useMedia } from '../state/media'
import { DECELERATE, SPATIAL_FAST } from '../lib/motion'
import { MascotImg } from './Mascots'
import { t } from '../i18n'

const TABS: { id: Tab; label: string; icon: ComponentType<IconProps> }[] = [
  { id: 'today', label: 'Oggi', icon: Restaurant },
  { id: 'week', label: 'Settimana', icon: CalendarMonth },
  { id: 'shop', label: 'Spesa', icon: ShoppingBasket },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
]

/** Badge M3: 16 px, colore di errore. */
function Badge({ n, max = 99, className = '' }: { n: number; max?: number; className?: string }) {
  return <span className={`flex h-4 min-w-[16px] items-center justify-center rounded-full bg-error px-1 text-label-small tabular-nums text-on-error ${className}`}>{n > max ? `${max}+` : n}</span>
}

/** Icona con l'indicatore attivo: una capsula che si apre dal centro. */
function NavIcon({ icon: Icon, active, badge = 0 }: { icon: ComponentType<IconProps>; active: boolean; badge?: number }) {
  return (
    <span className={`relative flex h-8 w-16 items-center justify-center ${active ? 'text-on-secondary-container' : ''}`}>
      {active && <motion.span className="absolute inset-0 rounded-full bg-secondary-container" initial={{ scaleX: 0.4, opacity: 0 }} animate={{ scaleX: 1, opacity: 1 }} transition={SPATIAL_FAST} />}
      <span className="state absolute inset-0 rounded-full group-hover:before:opacity-[0.08]" />
      <Icon filled={active} className="relative" />
      {badge > 0 && <Badge n={badge} className="absolute left-[36px] top-0.5" />}
    </span>
  )
}

/* ---------- Navigation bar (telefono, < 600 px) ---------- */
export function BottomNav({ shopBadge }: { shopBadge: number }) {
  const { tab, setTab } = useUi()
  return (
    <nav data-testid="nav-bar" className="nav-bar pb-safe absolute inset-x-0 bottom-0 z-40 bg-surface-container md:hidden" aria-label={t('Navigazione principale')}>
      <div className="flex h-20 items-stretch">
        {TABS.map(({ id, label, icon }) => {
          const active = tab === id
          return (
            <button key={id} onClick={() => setTab(id)} aria-label={t(label)} aria-current={active ? 'page' : undefined}
              className={`group flex min-w-0 flex-1 flex-col items-center justify-center gap-1 ${active ? 'text-on-surface' : 'text-on-surface-variant'}`}>
              <NavIcon icon={icon} active={active} badge={id === 'shop' ? shopBadge : 0} />
              <span className={`text-label-medium ${active ? '!font-bold' : ''}`}>{t(label)}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

/* ---------- Navigation rail (da 600 px): compatto sul tablet; da 840 px si apre e si chiude con il menu, e su PC (1200 px) parte già aperto,
 * con l'indicatore a tutta larghezza come il navigation drawer (che M3 Expressive non consiglia più) ---------- */
const RAIL_KEY = 'mealduo:rail'
function useRail(): { wide: boolean; canToggle: boolean; toggle: () => void } {
  const canToggle = useMedia(EXPANDED), large = useMedia(LARGE)
  const [pref, setPref] = useState<string | null>(() => { try { return localStorage.getItem(RAIL_KEY) } catch { return null } })
  const wide = canToggle && (pref === null ? large : pref === '1')
  const toggle = () => { const v = wide ? '0' : '1'; setPref(v); try { localStorage.setItem(RAIL_KEY, v) } catch { /* ignore */ } }
  return { wide, canToggle, toggle }
}

export function SideNav({ shopBadge, fabHost }: { shopBadge: number; fabHost: (el: HTMLElement | null) => void }) {
  const { tab, setTab, setAddFood } = useUi()
  const { wide, canToggle, toggle } = useRail()
  return (
    <aside className={`pt-safe hidden shrink-0 flex-col overflow-hidden bg-surface-container md:flex ${wide ? 'w-60' : 'w-24'}`}
      style={{ transition: 'width 400ms var(--md-sys-motion-easing-emphasized)' }}>
      <div className={`flex items-center gap-2 pt-4 ${wide ? 'pb-4' : 'pb-6'} ${wide ? 'px-5' : 'flex-col px-3'}`}>
        {canToggle && (
          <button type="button" className="icon-btn state" onClick={toggle} aria-expanded={wide} aria-label={wide ? t('Riduci il menu') : t('Espandi il menu')}>{wide ? <MenuOpen /> : <Menu />}</button>
        )}
        <MascotImg kind="mochi" className="h-10 w-auto shrink-0" />
        {wide && <span className="truncate text-title-large">Meal Duo</span>}
      </div>
      {/* menu aperto: l'azione principale sta qui in cima (il FAB della schermata, o «Aggiungi alimento» dove non c'è) */}
      {wide && (
        <div ref={fabHost} className="mb-4 flex h-14 shrink-0 px-3">
          {(tab === 'week' || tab === 'settings') && (
            <button type="button" className="fab state !shadow-1" onClick={() => { setAddFood(true); setTab('today') }}><Add />{t('Aggiungi alimento')}</button>
          )}
        </div>
      )}
      <nav className={`flex flex-1 flex-col ${wide ? 'gap-1 px-3' : 'gap-3'}`} aria-label={t('Navigazione principale')}>
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id
          const badge = id === 'shop' ? shopBadge : 0
          return wide ? (
            <button key={id} onClick={() => setTab(id)} aria-current={active ? 'page' : undefined} aria-label={t(label)}
              className={`state flex h-14 items-center gap-3 rounded-full px-4 text-left text-label-large ${active ? 'text-on-secondary-container' : 'text-on-surface-variant'}`}>
              {active && <motion.span layoutId="rail-active" className="absolute inset-0 rounded-full bg-secondary-container" transition={SPATIAL_FAST} />}
              <Icon filled={active} className="relative" />
              <span className="relative min-w-0 flex-1 truncate">{t(label)}</span>
              {badge > 0 && <Badge n={badge} className="relative" />}
            </button>
          ) : (
            <button key={id} onClick={() => setTab(id)} aria-current={active ? 'page' : undefined} aria-label={t(label)} title={t(label)}
              className={`group flex min-h-[56px] flex-col items-center justify-center gap-1 ${active ? 'text-on-surface' : 'text-on-surface-variant'}`}>
              <NavIcon icon={Icon} active={active} badge={badge} />
              <span className={`text-label-medium ${active ? '!font-bold' : ''}`}>{t(label)}</span>
            </button>
          )
        })}
      </nav>
    </aside>
  )
}

/* ---------- FAB: l'azione principale della schermata, portal su #shell-overlay; da 840 px è esteso, con il testo,
 * e con il menu aperto sta in cima al menu ---------- */
export function Fab({ onClick, label, icon }: { onClick: () => void; label: string; icon?: ReactNode }) {
  const { overlay, side } = useOverlay()
  const host = side ?? overlay
  if (!host) return null
  return createPortal(
    <motion.button type="button" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileTap={{ scale: 0.96 }} transition={SPATIAL_FAST} onClick={onClick} aria-label={label}
      className={side ? 'fab state !shadow-1' : 'fab fab-float state pointer-events-auto !absolute right-4 md:right-6'}>
      {icon ?? <Add />}<span className="hidden lg:inline">{label}</span>
    </motion.button>,
    host,
  )
}

/* ---------- Pillola di stato sync + campanella (header) ---------- */
const SYNC_UI: Record<SyncStatus, { label: string; cls: string; icon: ComponentType<IconProps> }> = {
  off: { label: 'Locale', cls: 'text-on-surface-variant', icon: AddHome },
  pending: { label: 'Da inviare', cls: 'text-primary', icon: Sync },
  syncing: { label: 'Sync…', cls: 'text-primary', icon: Sync },
  synced: { label: 'Sincronizzato', cls: 'text-success', icon: Cloud },
  offline: { label: 'Offline', cls: 'text-on-surface-variant', icon: CloudOff },
  error: { label: 'Errore', cls: 'text-error', icon: CloudAlert },
  auth: { label: 'Accedi', cls: 'text-primary', icon: CloudAlert },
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
    <button type="button" onClick={onClick} className={`btn btn-text state ${s.cls}`} aria-label={t(sync.fileId ? 'Sincronizzazione: {s}. Tocca per sincronizzare' : 'Sincronizzazione: {s}. Tocca per collegare Google Drive', { s: t(s.label) })}>
      <Icon size={20} className={sync.status === 'syncing' ? 'spin' : ''} />
      <span>{t(s.label)}</span>
    </button>
  )
}

export function NotificationBell() {
  const { unread, setCenterOpen } = useStore()
  return (
    <span className="relative">
      <button type="button" className="icon-btn state" aria-label={unread ? t('Notifiche ({n} non lette)', { n: unread }) : t('Notifiche')} onClick={() => setCenterOpen(true)}><Notifications /></button>
      {unread > 0 && <Badge n={unread} max={9} className="pointer-events-none absolute left-[22px] top-1" />}
    </span>
  )
}

/** Azioni a destra dell'header di ogni schermata. */
export function HeaderActions() {
  return <><SyncPill /><NotificationBell /></>
}

/* ---------- Snackbar: avviso breve in basso, sopra la barra e il FAB; a sinistra su schermi grandi ---------- */
export function SnackbarHost({ children }: { children: ReactNode }) {
  return <div className="pointer-events-none snackbar-host absolute inset-x-4 z-[70] flex flex-col items-center gap-2 md:left-6 md:right-auto md:w-[min(420px,calc(100%-120px))] md:items-start">{children}</div>
}

export const SNACKBAR = 'pointer-events-auto flex min-h-[48px] w-full items-center rounded-xs bg-inverse-surface text-body-medium text-inverse-on-surface shadow-3'
export const SNACKBAR_MOTION = {
  initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, transition: { duration: 0.1 } }, transition: { duration: 0.25, ease: DECELERATE },
}

export function Toast() {
  const { toast } = useUi()
  return (
    <AnimatePresence mode="wait">
      {toast && <motion.div key={toast} role="status" className={`${SNACKBAR} px-4 py-3`} {...SNACKBAR_MOTION}>{toast}</motion.div>}
    </AnimatePresence>
  )
}

/* ---------- Celebrazione (coriandoli a stella dal punto del tocco, §3.3) ---------- */
const CONFETTI = ['text-primary', 'text-tertiary', 'text-error', 'text-secondary', 'text-success']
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
              <motion.span key={i} className={`absolute ${CONFETTI[i % CONFETTI.length]}`} style={{ left: celebration.x, top: celebration.y }}
                initial={{ x: 0, y: 0, opacity: 1, scale: 0.4, rotate: 0 }}
                animate={{ x: Math.cos(a) * r, y: Math.sin(a) * r, opacity: 0, scale: 1, rotate: 180 + i * 20 }}
                transition={{ duration: 0.9, ease: 'easeOut' }}>
                <Star size={16} filled />
              </motion.span>
            )
          })}
          <motion.div className="absolute -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-label-large text-on-primary"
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
