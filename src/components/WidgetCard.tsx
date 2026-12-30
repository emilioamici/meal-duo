import { useEffect, useState } from 'react'
import { ConfirmButton, TextField } from './ui'
import { useStore } from '../state/store'
import { engine } from '../sync/engine'
import { claimWidget, parseWidgetCode, revokeWidgets, widgetAvailable, widgetStatus, type WidgetStatus } from '../sync/widget'
import { useUpdateBusy } from '../lib/updateGuard'
import { t, tp } from '../i18n'

/** Collega il widget dell'iPhone che mostra e spunta gli integratori di oggi. Compare solo se il server lo supporta. */
export function WidgetCard() {
  const { sync, me } = useStore()
  const fileId = sync.fileId
  const [avail, setAvail] = useState(false)
  const [state, setState] = useState<WidgetStatus | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)
  useUpdateBusy(busy || code !== '')

  const auth = (): string => {
    const tok = engine.currentToken()
    if (!tok) throw new Error(t('Sessione Google scaduta: riconnettiti e riprova.'))
    return tok
  }
  const run = async (fn: () => Promise<void>) => {
    setMsg(null); setBusy(true)
    try { await fn() } catch (e) { setMsg({ text: e instanceof Error ? e.message : String(e), bad: true }) } finally { setBusy(false) }
  }

  useEffect(() => { void widgetAvailable().then(setAvail) }, [])
  useEffect(() => {
    if (avail && fileId && me) void run(async () => setState(await widgetStatus(fileId, auth())))
  }, [avail, fileId, me?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!avail || !fileId || !me) return null
  const parsed = parseWidgetCode(code)
  const connect = () => run(async () => {
    await claimWidget(fileId, auth(), parsed!)
    setCode('')
    setMsg({ text: t('Fatto. Torna al widget e tocca «Ho inserito il codice»: può servire un minuto.') })
  })
  const disconnect = () => run(async () => {
    await revokeWidgets(fileId, auth())
    setState((s) => (s ? { ...s, widgets: 0 } : s))
    setMsg({ text: t('Widget scollegati.') })
  })

  return (
    <section className="box" data-testid="widget-card">
      <h3 className="text-title-medium">{t('Widget per iPhone')}</h3>
      <p className="mt-1 text-on-surface-variant">{t('I tuoi integratori di oggi sulla schermata Home, da spuntare senza aprire l\'app. Tocca «Collega» nel widget e scrivi qui il codice che compare.')}</p>
      {state && !state.house && <p className="note mt-2">{t('La famiglia non è collegata al server: chi l\'ha creata deve aprire l\'app con l\'accesso persistente attivo.')}</p>}
      <form className="mt-3" onSubmit={(e) => { e.preventDefault(); if (parsed && !busy) void connect() }}>
        <TextField label={t('Codice del widget')} value={code} placeholder="ABCD-EFGH" maxLength={12} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} onChange={(e) => setCode(e.target.value)} />
        <button type="submit" className="btn btn-filled state mt-2 w-full" disabled={busy || !parsed}>{t('Collega il widget')}</button>
      </form>
      {state && state.widgets > 0 && (
        <>
          <p className="mt-3 text-on-surface-variant">{tp(state.widgets, '{n} widget collegato', '{n} widget collegati', { n: state.widgets })}</p>
          <ConfirmButton className="btn btn-tonal state mt-2 w-full" title={t('Scollegare i widget?')} text={t('Smettono di mostrare i tuoi integratori finché non li colleghi di nuovo.')} label={t('Scollega i widget')} onConfirm={() => void disconnect()} />
        </>
      )}
      {msg && <p role="status" className={`mt-2 ${msg.bad ? 'font-medium text-error' : 'text-on-surface-variant'}`}>{msg.text}</p>}
    </section>
  )
}
