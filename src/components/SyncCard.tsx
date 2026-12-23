import { useEffect, useState } from 'react'
import { Cloud, CloudOff, LinkOff, Logout, Person, Sync, VerifiedUser } from './icons'
import { ConfirmButton, ErrorNote } from './ui'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { engine } from '../sync/engine'
import { brokerAvailable } from '../sync/auth'
import { pickerConfigured } from '../sync/picker'
import { useUpdateBusy } from '../lib/updateGuard'
import { t } from '../i18n'

export const STATUS_LABEL: Record<string, string> = {
  off: 'Non collegato', auth: 'Riconnessione necessaria', pending: 'Da sincronizzare', syncing: 'Sincronizzazione…',
  synced: 'Sincronizzato', offline: 'Offline', error: 'Errore',
}
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * Stato della sincronizzazione e gestione dell'account (stessa scheda di MoneyDuo). Il collegamento alla famiglia avviene dal
 * Gate / dal foglio «Collega Google Drive»; l'ID famiglia (l'ID del file) lo copia il proprietario dalla scheda Famiglia.
 */
export function SyncCard() {
  const { sync, cacheOk } = useStore()
  const { setConnectOpen } = useUi()
  const [busy, setBusy] = useState(false)
  useUpdateBusy(busy)
  const [err, setErr] = useState('')
  const [broker, setBroker] = useState(false)
  useEffect(() => { void brokerAvailable().then(setBroker) }, [])

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) { setErr(msg(e)) } finally { setBusy(false) }
  }

  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <span className={`rounded-full p-2.5 ${sync.status === 'synced' ? 'bg-success-container text-on-success-container' : 'bg-surface-container-highest text-on-surface-variant'}`}>{sync.status === 'offline' ? <CloudOff size={20} /> : <Cloud size={20} />}</span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{t('Sincronizzazione Google Drive')}</p>
          <p className="truncate text-body-small text-on-surface-variant">{t(STATUS_LABEL[sync.status])}{sync.lastSyncAt && sync.status === 'synced' ? ` · ${when(sync.lastSyncAt)}` : ''}</p>
        </div>
      </div>
      {sync.email && <p className="mb-3 flex items-center gap-2 text-body-medium text-on-surface-variant"><Person size={20} />{sync.email}</p>}
      {sync.bridged && <p className="note mb-3">{t('Sei entrato dall’invito: il database si apre dal server della famiglia (il Worker), senza selettore di Google.')}</p>}

      {sync.persistent ? (
        <p className="note-success mb-3 flex items-start gap-2"><VerifiedUser size={20} />{t('Accesso persistente attivo: la sessione Google si rinnova da sola, anche in background.')}</p>
      ) : broker && sync.fileId ? (
        <button className="btn btn-tonal state mb-3 w-full" disabled={busy} onClick={() => run(() => engine.signIn())}><VerifiedUser size={20} />{t('Attiva l\'accesso persistente')}</button>
      ) : null}
      {!cacheOk && <p className="note mb-3-info">{t('Non riesco a salvare una copia dei dati su questo dispositivo (spazio del browser esaurito o archiviazione bloccata): a ogni apertura serve la connessione.')}</p>}
      {(sync.error || err) && <ErrorNote className="mb-3">{err || sync.error}</ErrorNote>}

      {!sync.fileId ? (
        <>
          <p className="mb-3 text-body-medium text-on-surface-variant">{t('Stai usando i dati solo su questo dispositivo. Collega Google Drive per condividere la famiglia e avere la spesa sempre aggiornata.')}</p>
          <button className="btn btn-filled state w-full" onClick={() => setConnectOpen(true)}><Cloud size={20} />{t('Collega Google Drive')}</button>
        </>
      ) : (
        <>
          {pickerConfigured() && sync.status === 'error' && (
            <button className="btn btn-tonal state mb-3 w-full" disabled={busy} onClick={() => run(async () => {
              const f = await engine.pickDatabase()
              if (!f) return
              if (f.id !== sync.fileId) throw new Error(t('Hai scelto un file diverso da quello collegato: scegli «{name}».', { name: sync.fileName ?? '' }))
              await engine.syncNow()
            })}><Cloud size={20} />{t('Scegli di nuovo il database')}</button>
          )}
          {!sync.signedIn ? (
            <button className="btn btn-filled state w-full" disabled={busy} onClick={() => run(() => engine.signIn())}>{t('Riconnetti Google Drive')}</button>
          ) : (
            <button className="btn btn-tonal state w-full" disabled={busy || sync.status === 'syncing'} onClick={() => void engine.syncNow()}><Sync size={20} className={sync.status === 'syncing' ? 'spin' : ''} />{t('Sincronizza ora')}</button>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn btn-outlined state" disabled={busy} onClick={() => run(() => engine.signIn({ selectAccount: true }))}><Person size={20} />{t('Cambia account')}</button>
            <ConfirmButton className="btn btn-outlined" title={t('Scollegare la famiglia?')} text={t('Questo dispositivo smette di sincronizzarsi; il file su Google Drive resta.')} label={<><LinkOff size={20} />{t('Scollega')}</>} onConfirm={() => engine.unlink()} />
            <ConfirmButton className="btn btn-outlined" title={t('Uscire dall\'account Google?')} text={t('Per tornare a sincronizzare dovrai accedere di nuovo.')} label={<><Logout size={20} />{t('Esci')}</>} onConfirm={() => void engine.signOut()} />
          </div>
        </>
      )}
    </div>
  )
}
