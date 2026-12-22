import { registerSW } from 'virtual:pwa-register'
import { flush } from '../state/cache'
import { engine } from '../sync/engine'
import { canReloadNow } from './updateGuard'
import { isSafeMoment } from './updateMoment'

const HOUR = 60 * 60 * 1000
const RETRY = 5000

/**
 * Aggiornamento automatico, senza pulsanti: cerca una nuova versione all'apertura, ogni ora e quando l'app torna in primo piano.
 * Il service worker nuovo si installa subito; la pagina si ricarica solo in un momento sicuro (`isSafeMoment`) e mai se si
 * perderebbe qualcosa (`canReloadNow`). Se il momento non arriva, la versione nuova parte comunque alla prossima apertura.
 */
export function startAutoUpdate(): void {
  let registration: ServiceWorkerRegistration | undefined
  let pending = false
  let applying = false
  let touched = false
  let openedAt = Date.now()

  const tryApply = async () => {
    const ready = () => canReloadNow() && engine.getSnapshot().status !== 'syncing'
      && isSafeMoment({ hidden: document.visibilityState === 'hidden', touched, sinceOpen: Date.now() - openedAt })
    if (!pending || applying || !ready()) return
    applying = true
    await flush() // la copia locale va scritta prima di ricaricare
    if (ready()) window.location.reload()
    else applying = false
  }

  registerSW({
    immediate: true,
    onRegisteredSW: (_url, reg) => { registration = reg },
    onNeedReload: () => {
      if (pending) return
      pending = true
      void tryApply()
      window.setInterval(() => void tryApply(), RETRY) // es. in background, ma con una sincronizzazione ancora in corso
    },
  })

  const check = () => { void registration?.update().catch(() => undefined) } // offline: si riprova la prossima volta
  window.setInterval(check, HOUR)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { touched = false; openedAt = Date.now(); check() } // tornare all'app vale come riaprirla
    void tryApply()
  })
  for (const type of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(type, () => { touched = true }, { capture: true, passive: true })
}
