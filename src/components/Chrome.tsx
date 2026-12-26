import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useState, type ComponentType, type ReactNode } from 'react'
import { Add, CalendarMonth, Check, Cloud, CloudOff, ErrorIcon, History, Menu, MenuOpen, Notifications, Restaurant, Settings, ShoppingBasket, Star, Sync, type IconProps } from './icons'
import { useStore } from '../state/store'
import { engine, type SyncStatus } from '../sync/engine'
import { useUi, type Tab } from '../state/ui'
import { useOverlay } from '../state/overlay'
import { EXPANDED, LARGE, MEDIUM, useMedia } from '../state/media'
import { DECELERATE, SPATIAL_FAST } from '../lib/motion'
import { MascotImg } from './Mascots'
import { t } from '../i18n'

const TABS: { id: Tab; label: string; icon: ComponentType<IconProps> }[] = [
  { id: 'today', label: 'Oggi', icon: Restaurant },
  { id: 'week', label: 'Piano', icon: CalendarMonth },
  { id: 'history', label: 'Storico', icon: History },
  { id: 'shop', label: 'Spesa', icon: ShoppingBasket },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
]
/** Sul telefono le Impostazioni non sono una scheda in basso: si aprono dall'ingranaggio in alto a destra (come in Money Duo). */
const BOTTOM_TABS = TABS.filter((x) => x.id !== 'settings')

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
        {BOTTOM_TABS.map(({ id, label, icon }) => {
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
  const visible = useMedia(MEDIUM)
  return (
    <aside data-wide={wide || undefined} className={`pt-safe hidden shrink-0 flex-col overflow-hidden bg-surface-container md:flex ${wide ? 'w-60' : 'w-24'}`}
      style={{ transition: 'width 400ms var(--md-sys-motion-easing-emphasized)' }}>
      <div className={`flex items-center gap-2 pb-4 pt-4 ${wide ? 'px-5' : 'justify-center'}`}>
        {canToggle && (
          <button type="button" className="icon-btn state" onClick={toggle} aria-expanded={wide} aria-label={wide ? t('Riduci il menu') : t('Espandi il menu')}>{wide ? <MenuOpen /> : <Menu />}</button>
        )}
        {wide && <span className="truncate text-title-large">Meal <span className="text-primary">Duo</span></span>}
      </div>
      {/* l'azione principale sta qui in cima, come in Money Duo: con il testo a menu aperto, solo l'icona a menu stretto (il FAB della schermata, o «Aggiungi alimento» dove non c'è) */}
      {visible && (
        <div ref={fabHost} className={`mb-4 flex h-14 shrink-0 px-3 ${wide ? '' : 'justify-center'}`}>
          {(tab === 'week' || tab === 'history' || tab === 'settings') && (
            <button type="button" className="fab state !shadow-1" aria-label={t('Aggiungi alimento')} onClick={() => { setAddFood(true); setTab('today') }}><Add /><span className="fab-label">{t('Aggiungi alimento')}</span></button>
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

/* ---------- FAB: l'azione principale della schermata, sul telefono in basso a destra (portal su #shell-overlay),
 * da 600 px in cima al menu laterale, con il testo quando il menu è aperto ---------- */
export function Fab({ onClick, label, icon }: { onClick: () => void; label: string; icon?: ReactNode }) {
  const { overlay, side } = useOverlay()
  const host = side ?? overlay
  if (!host) return null
  return createPortal(
    <motion.button type="button" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileTap={{ scale: 0.96 }} transition={SPATIAL_FAST} onClick={onClick} aria-label={label}
      className={side ? 'fab state !shadow-1' : 'fab fab-float state pointer-events-auto !absolute right-4'}>
      {icon ?? <Add />}{side && <span className="fab-label">{label}</span>}
    </motion.button>,
    host,
  )
}

/* ---------- Azioni in alto a destra: sincronizzazione, campanella, impostazioni ---------- */
const SYNC_LABEL: Record<SyncStatus, string> = { off: 'Locale', pending: 'Da inviare', syncing: 'Sync…', synced: 'Sincronizzato', offline: 'Offline', error: 'Errore', auth: 'Accedi' }

/**
 * Solo il simbolo, come in Money Duo: nuvola con la spunta verde = sincronizzato; frecce che girano = in corso; punto esclamativo rosso = offline,
 * errore o accesso scaduto; puntino = modifiche ancora da inviare; nuvola barrata = dati solo su questo dispositivo.
 * Al tocco sincronizza (almeno 600 ms di frecce, per far vedere che è partito), oppure collega Drive, rifà l'accesso o apre i dettagli.
 */
export function SyncButton() {
  const { sync } = useStore()
  const { setConnectOpen, showToast, setTab, setSyncDetails } = useUi()
  const [busy, setBusy] = useState(false)
  const s = sync.fileId ? sync.status : 'off'
  const label = t(SYNC_LABEL[s])
  const spinning = s !== 'off' && (busy || s === 'syncing')
  const alert = s === 'offline' || s === 'error' || s === 'auth'
  const tap = async () => {
    if (s === 'off') return setConnectOpen(true)
    if (s === 'auth') return void engine.signIn().catch((e: Error) => showToast(e.message))
    if (alert) { setSyncDetails(true); return setTab('settings') }
    if (busy) return
    setBusy(true)
    await Promise.all([engine.syncNow().catch(() => undefined), new Promise((r) => setTimeout(r, 600))])
    setBusy(false)
  }
  return (
    <button type="button" onClick={() => void tap()} className="icon-btn state" title={label} data-testid="sync-btn" data-status={s}
      aria-label={s === 'off' ? t('Sincronizzazione: {s}. Tocca per collegare Google Drive', { s: label })
        : alert && s !== 'auth' ? t('Sincronizzazione: {s}. Tocca per vedere i dettagli', { s: label })
        : s === 'auth' ? t('Sincronizzazione: {s}. Tocca per accedere di nuovo', { s: label })
        : t('Sincronizzazione: {s}. Tocca per sincronizzare', { s: label })}>
      {spinning ? <Sync className="spin text-primary" />
        : s === 'off' ? <CloudOff />
        : alert ? <ErrorIcon className="text-error" />
        : <><Cloud /><Check size={16} className="sync-check absolute bottom-1 right-0.5 text-success" /></>}
      {!spinning && s !== 'off' && (sync.dirty || s === 'pending') && <span aria-hidden className="absolute right-1 top-1 h-2 w-2 rounded-full bg-primary" />}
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

/** Azioni a destra dell'header di ogni schermata; l'ingranaggio solo sul telefono, perché da 600 px le Impostazioni sono nel menu laterale. */
export function HeaderActions() {
  const { tab, setTab } = useUi()
  return (
    <>
      <SyncButton /><NotificationBell />
      {tab !== 'settings' && <button type="button" className="icon-btn state md:hidden" aria-label={t('Impostazioni')} title={t('Impostazioni')} data-testid="settings-btn" onClick={() => setTab('settings')}><Settings /></button>}
    </>
  )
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
