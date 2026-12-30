import { t } from '../i18n'
import { pushUrl } from './push'

/**
 * Widget dell'iPhone per gli integratori (vedi worker/src/widget.ts): il widget mostra un codice, qui lo si inserisce una volta con il proprio
 * accesso Google e da quel momento può leggere e segnare gli integratori di oggi di chi l'ha collegato, nient'altro.
 */
export interface WidgetStatus { widgets: number; house: boolean }

let availability: Promise<boolean> | null = null
/** Il Worker è aggiornato e dichiara il widget? (dopo un errore di rete si riprova alla prossima apertura della sezione) */
export function widgetAvailable(): Promise<boolean> {
  const base = pushUrl()
  if (!base) return Promise.resolve(false)
  availability ??= fetch(base + '/health').then((r) => r.json()).then((j) => j?.widget === true).catch(() => { availability = null; return false })
  return availability
}

async function post<T>(path: string, auth: string, body: unknown): Promise<T> {
  const r = await fetch(pushUrl() + path, { method: 'POST', headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const j = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw new Error(j.error || t('Server notifiche: errore {status}', { status: r.status }))
  return j
}

/** Il codice come lo scrive la persona → gli 8 caratteri del widget (null se non può essere un codice). */
export function parseWidgetCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]/g, '')
  return /^[A-HJ-NP-Z2-9]{8}$/.test(s) ? s : null
}

export const widgetStatus = (fileId: string, auth: string) => post<WidgetStatus>('/widget/status', auth, { fileId })
export const claimWidget = (fileId: string, auth: string, code: string) => post<{ ok: true }>('/widget/claim', auth, { fileId, code })
export const revokeWidgets = (fileId: string, auth: string) => post<{ ok: true }>('/widget/revoke', auth, { fileId })
