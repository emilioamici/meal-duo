import { AnimatePresence, motion } from 'framer-motion'
import { CalendarMonth, CheckBox, Close, ShoppingBasket } from './icons'
import { MascotImg } from './Mascots'
import { SNACKBAR, SNACKBAR_MOTION } from './Chrome'
import { Sheet } from './ui'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import type { Notif } from '../lib/notifications'
import { t, locale } from '../i18n'

const ago = (iso: string): string => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 1) return t('ora')
  if (m < 60) return t('{n} min fa', { n: m })
  if (m < 1440) return t('{n} h fa', { n: Math.round(m / 60) })
  return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' }).format(new Date(iso))
}

const Icon = ({ n }: { n: Notif }) => (
  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${n.kind === 'plan' ? 'bg-secondary-container text-on-secondary-container' : 'bg-success-container text-on-success-container'}`}>
    {n.kind === 'plan' ? <CalendarMonth size={20} /> : n.kind === 'check' ? <CheckBox size={20} /> : <ShoppingBasket size={20} />}
  </span>
)

/** Elenco delle notifiche; toccandone una si apre la schermata relativa (spesa o giorno del piano). */
export function NotificationCenter() {
  const { notifications, centerOpen, setCenterOpen, markRead, markAllRead, clearNotifications, unread } = useStore()
  const { setTab, setDay, setMemberId } = useUi()
  const open = (n: Notif) => {
    markRead(n.id)
    setCenterOpen(false)
    if (n.kind === 'plan') { if (n.memberId) setMemberId(n.memberId); if (n.day !== undefined) setDay(n.day); setTab('today') } else setTab('shop')
  }
  return (
    <Sheet open={centerOpen} onClose={() => setCenterOpen(false)} title={t('Notifiche')} side>
      {notifications.length === 0 ? (
        <div className="py-10 text-center text-body-medium text-on-surface-variant">
          <MascotImg kind="mochi-sleep" className="mx-auto mb-3 h-24 w-auto" />
          <p className="font-medium text-on-surface">{t('Nessuna notifica')}</p>
          <p className="mx-auto mt-1 max-w-xs">{t('Ti avviso quando un altro membro aggiunge una voce alla spesa, spunta un articolo o modifica il tuo piano.')}</p>
        </div>
      ) : (
        <>
          <ul className="-mx-6">
            {notifications.map((n) => (
              <li key={n.id}>
                <button className="state flex w-full items-start gap-4 px-6 py-3 text-left" onClick={() => open(n)}>
                  <Icon n={n} />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-body-medium ${n.read ? '' : 'font-medium'}`}>{n.title}</span>
                    <span className="block text-body-small text-on-surface-variant">{n.body}</span>
                    <span className="mt-0.5 block text-body-small text-on-surface-variant">{ago(n.at)}</span>
                  </span>
                  {!n.read && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-error" aria-label={t('Non letta')} />}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button className="btn btn-tonal state" disabled={unread === 0} onClick={markAllRead}>{t('Segna tutte come lette')}</button>
            <button className="btn btn-text state" onClick={clearNotifications}>{t('Svuota')}</button>
          </div>
        </>
      )}
    </Sheet>
  )
}

/** Snackbar in basso quando arriva una nuova notifica mentre l'app è aperta. */
export function NotificationToast() {
  const { toast, dismissToast, setCenterOpen } = useStore()
  return (
    <AnimatePresence>
      {toast && (
        <motion.div key={toast.id} role="status" aria-live="polite"
          className={`${SNACKBAR} gap-1 pr-1`} {...SNACKBAR_MOTION}>
          <button className="state flex min-w-0 flex-1 items-center gap-3 rounded-xs py-2 pl-4 text-left" onClick={() => { dismissToast(); setCenterOpen(true) }}>
            <Icon n={toast} />
            <span className="min-w-0"><span className="block truncate font-medium">{toast.title}</span><span className="block truncate text-body-small">{toast.body}</span></span>
          </button>
          <button className="icon-btn state !text-inverse-on-surface" aria-label={t('Chiudi')} onClick={dismissToast}><Close size={20} /></button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
