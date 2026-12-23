import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { BottomNav, Celebration, SideNav, SnackbarHost, Toast } from './components/Chrome'
import { StoreProvider, useStore } from './state/store'
import { UiProvider, useUi, type Tab } from './state/ui'
import { TodayView } from './views/TodayView'
import { WeekView } from './views/WeekView'
import { ShoppingView } from './views/ShoppingView'
import { SettingsView } from './views/SettingsView'
import { OverlayCtx } from './state/overlay'
import { ConnectSheet } from './components/ConnectSheet'
import { WhatsNew } from './components/WhatsNew'
import { IdentityGuard } from './components/IdentityGuard'
import { NotificationCenter, NotificationToast } from './components/Notifications'
import { useLang } from './i18n'
import { Gate } from './components/Gate'
import { isLocalMode } from './lib/localMode'
import { pendingInvite } from './sync/invite'
import { isPristine } from './services/dbOps'
import { markSeen, seenVersion } from './lib/whatsNew'
import { useSuppReminderSync } from './sync/suppReminders'
import { ACCELERATE, DECELERATE } from './lib/motion'
import { buildShoppingList, shoppingProgress } from './services/shoppingListEngine'

function AppShell() {
  const { tab, setTab } = useUi()
  const { db } = useStore()
  useSuppReminderSync()
  const { filters } = useUi()
  const scroller = useRef<HTMLDivElement>(null)
  const [overlay, setOverlay] = useState<HTMLElement | null>(null)
  const [appbar, setAppbar] = useState<HTMLElement | null>(null)
  const [scrolled, setScrolled] = useState(false) // contenuto sotto la top app bar
  const hosts = useMemo(() => ({ overlay, appbar }), [overlay, appbar])
  useEffect(() => { scroller.current?.scrollTo({ top: 0 }) }, [tab])

  // da tastiera (PC): 1–4 cambiano schermata, se non si sta scrivendo e non c'è un foglio aperto
  useEffect(() => {
    const order: Tab[] = ['today', 'week', 'shop', 'settings']
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      const el = e.target as HTMLElement | null
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
      const i = ['1', '2', '3', '4'].indexOf(e.key)
      if (i >= 0) setTab(order[i])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setTab])

  const badge = useMemo(() => {
    const p = shoppingProgress(db, buildShoppingList(db, filters))
    return p.total - p.done
  }, [db, filters])

  return (
    <OverlayCtx.Provider value={hosts}>
      {/* telefono: contenuto e navigation bar in basso; da 600 px navigation rail a sinistra e contenuto a tutta larghezza (colonne su schermi larghi) */}
      <div className="flex h-full">
        <SideNav shopBadge={badge} />
        <div className="flex h-full min-w-0 flex-1 flex-col">
          <div ref={setAppbar} data-testid="app-bar" className={`pt-safe z-20 shrink-0 transition-colors duration-200 ${scrolled ? 'bg-surface-container' : 'bg-surface'}`} />
          <div className="relative min-h-0 flex-1">
            <div ref={scroller} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)} className="h-full overflow-y-auto overflow-x-hidden overscroll-contain px-4 pb-24 md:px-6">
              {/* cambio di destinazione: dissolvenza «fade through» */}
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={tab} className="mx-auto w-full max-w-[1200px] pt-2"
                  initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1, transition: { duration: 0.21, ease: DECELERATE } }}
                  exit={{ opacity: 0, transition: { duration: 0.09, ease: ACCELERATE } }}>
                  {tab === 'today' && <TodayView />}
                  {tab === 'week' && <WeekView />}
                  {tab === 'shop' && <ShoppingView />}
                  {tab === 'settings' && <SettingsView />}
                </motion.div>
              </AnimatePresence>
            </div>
            <div id="shell-overlay" ref={setOverlay} className="pointer-events-none absolute inset-0 z-30" />
            <SnackbarHost><NotificationToast /><Toast /></SnackbarHost>
          </div>
          <BottomNav shopBadge={badge} />
          <NotificationCenter />
          <ConnectSheet />
          <WhatsNew />
          <IdentityGuard />
        </div>
      </div>
      <Celebration />
    </OverlayCtx.Provider>
  )
}

/**
 * Senza un database collegato si passa dal Gate (login Google); con il database collegato l'app funziona anche offline.
 * Sessione scaduta (con famiglia collegata): il Gate di riconnessione copre tutto e i dati non si vedono; l'app resta montata sotto,
 * inerte, così quello che stavi scrivendo non si perde e dopo l'accesso si riprende da dove si era.
 */
function Root() {
  const { sync, db } = useStore()
  useLang() // al cambio lingua si ridisegna tutto
  // prima installazione (nessun dato né famiglia): niente da raccontare, si ricorda la versione già dalla schermata di accesso,
  // così chi crea la famiglia dopo non vede subito «Novità»
  useEffect(() => { if (seenVersion() === null && isPristine(db) && !sync.fileId) markSeen() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [local, setLocal] = useState(() => !pendingInvite() && (isLocalMode() || !isPristine(db))) // chi ha già dati propri non vede il Gate; un invito lo apre sempre
  if (!sync.fileId && !local) return <Gate onLocal={() => setLocal(true)} />
  const locked = !!sync.fileId && sync.status === 'auth'
  return (
    <>
      <div className="h-full" aria-hidden={locked || undefined} {...(locked ? { inert: true } : {})}><AppShell /></div>
      {locked && <div className="fixed inset-0 z-[100] overflow-y-auto bg-surface" data-testid="login-overlay"><Gate reconnect /></div>}
    </>
  )
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <StoreProvider>
        <UiProvider>
          <Root />
        </UiProvider>
      </StoreProvider>
    </MotionConfig>
  )
}
