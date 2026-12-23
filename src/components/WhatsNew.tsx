import { useEffect } from 'react'
import { Celebration } from './icons'
import { Sheet } from './ui'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { RELEASES, type Release } from '../data/releases'
import { APP_VERSION } from '../lib/version'
import { markSeen, releasesToShow, seenVersion } from '../lib/whatsNew'
import { isPristine } from '../services/dbOps'
import { lang, locale, t } from '../i18n'

const pick = (x: { it: string; en: string }) => (lang() === 'en' ? x.en : x.it)
const when = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })

/** Alla prima apertura dopo un aggiornamento mostra cosa è cambiato; dalle Impostazioni si rivede tutta la cronologia. */
export function WhatsNew() {
  const { whatsNew, setWhatsNew } = useUi()
  const { db, sync } = useStore()

  useEffect(() => {
    const seen = seenVersion()
    if (seen === APP_VERSION) return
    // prima installazione, ancora senza dati né famiglia: niente da raccontare, si ricorda solo la versione
    if (seen === null && isPristine(db) && !sync.fileId) return markSeen()
    if (releasesToShow(seen).length === 0) return markSeen()
    setWhatsNew('new')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const list: Release[] = whatsNew === 'all' ? RELEASES : releasesToShow(seenVersion())
  const close = () => { markSeen(); setWhatsNew(null) }
  return (
    <Sheet open={!!whatsNew} onClose={close} title={whatsNew === 'all' ? t('Novità') : t('Novità dell\'aggiornamento')}
      footer={<button className="sheet-action state" onClick={close}>{t('Ho capito')}</button>}>
      <div className="space-y-5 pt-2">
        {list.map((r) => (
          <section key={r.version}>
            <p className="flex items-center gap-2 text-label-medium text-on-surface-variant">
              <Celebration size={18} className="text-primary" />{t('Versione {v}', { v: r.version })} · {when(r.date)}
              {r.version === APP_VERSION && <span className="rounded-full bg-primary-container px-2 py-0.5 text-label-small text-on-primary-container">{t('in uso')}</span>}
            </p>
            <h3 className="mt-1 text-title-large">{pick(r.title)}</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-body-medium">
              {r.items.map((it) => <li key={it.it}>{pick(it)}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  )
}
