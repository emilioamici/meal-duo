import { useEffect, useMemo } from 'react'
import { useStore } from '../state/store'
import { engine } from './engine'
import { pushConfigured } from './push'
import { remindersAvailable, saveSuppReminders, timeZone } from './reminders'
import { suppReminderRules } from '../services/supplements'
import { lang } from '../i18n'

/**
 * Tiene allineati i promemoria degli integratori sul server delle notifiche: quando cambiano gli integratori del proprio membro
 * (orari, giorni, pausa, promemoria acceso/spento, anche da un altro dispositivo) l'app manda le nuove regole da sola.
 * Si ricorda su questo dispositivo cosa ha già mandato, così non chiama il server a ogni modifica che non tocca i promemoria.
 */
const KEY = 'mealduo:suppRem:'
const read = (k: string): string | null => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* noop */ } }

export function useSuppReminderSync(): void {
  const { db, me, sync } = useStore()
  const rules = useMemo(() => (me ? suppReminderRules(db, me.id) : []), [db, me])
  const sig = JSON.stringify([rules, timeZone(), lang()])
  const fileId = sync.fileId
  const meId = me?.id
  useEffect(() => {
    if (!fileId || !meId || !pushConfigured() || sync.status === 'auth' || sync.status === 'offline') return
    const k = `${KEY}${fileId}:${meId}`
    const prev = read(k)
    if (prev === sig || (prev === null && rules.length === 0)) return
    const timer = window.setTimeout(() => {
      void (async () => {
        if (!(await remindersAvailable())) return
        const tok = engine.currentToken()
        if (!tok) return
        try { await saveSuppReminders(fileId, tok, rules); write(k, sig) } catch { /* si riprova alla prossima modifica o riconnessione */ }
      })()
    }, 2500)
    return () => window.clearTimeout(timer)
  }, [sig, fileId, meId, sync.status]) // eslint-disable-line react-hooks/exhaustive-deps
}
