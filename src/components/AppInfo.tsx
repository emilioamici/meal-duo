import { useState, type ReactNode } from 'react'
import { lang, t } from '../i18n'
import { ABOUT_LINKS, APP_VERSION, AUTHOR, DUOAPPS_URL, type AboutLinkId } from '../lib/version'
import { useUi } from '../state/ui'
import { AddHome, Campaign, ChevronRight, Help, Link, OpenInNew } from './icons'
import { InstallSheet } from './InstallSheet'

/** Marchi dei social (non sono tra i Material Symbols): gli stessi disegni di Money Duo e Password Duo. */
function BrandIcon({ id, size = 18 }: { id: AboutLinkId; size?: number }) {
  const base = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false, className: 'shrink-0' } as const
  if (id === 'linkedin') return <svg {...base} fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /></svg>
  if (id === 'instagram') return <svg {...base} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" /><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" /></svg>
  return <svg {...base} fill="currentColor"><path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.9 1.2 1.9 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.7 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3" /></svg>
}

/** Riga toccabile: apre un foglio (`onClick`) o una pagina in un'altra scheda (`href`). */
function Row({ icon, title, hint, testid, onClick, href }: { icon: ReactNode; title: string; hint: string; testid?: string; onClick?: () => void; href?: string }) {
  const className = 'state flex min-h-[72px] w-full items-center gap-4 px-4 py-2 text-left'
  const body = (
    <>
      <span className="text-on-surface-variant">{icon}</span>
      <span className="min-w-0 flex-1"><span className="block text-body-large">{title}</span><span className="block text-body-medium text-on-surface-variant">{hint}</span></span>
      <span className="text-on-surface-variant">{href ? <OpenInNew size={20} /> : <ChevronRight />}</span>
    </>
  )
  return href
    ? <a className={className} href={href} target="_blank" rel="noopener noreferrer" data-testid={testid}>{body}</a>
    : <button type="button" className={className} onClick={onClick} data-testid={testid}>{body}</button>
}

/** Impostazioni → «Info sull'app»: le stesse voci delle altre app Duo (versione, novità, guida, installazione, app Duo, autore). */
export function AppInfo() {
  const { setWhatsNew } = useUi()
  const [install, setInstall] = useState(false)
  return (
    <div data-testid="app-info">
      <div className="flex items-center gap-4">
        <img src={import.meta.env.BASE_URL + 'icons/pwa-192.png'} alt="" draggable={false} className="h-14 w-14 shrink-0 rounded-lg" />
        <div className="min-w-0">
          <p className="text-title-large">Meal Duo</p>
          <p className="text-label-large text-primary" data-testid="app-version">{t('Versione {v}', { v: APP_VERSION })}</p>
          <p className="text-body-medium text-on-surface-variant">{t('I pasti della settimana e la spesa che si calcola da sola.')}</p>
        </div>
      </div>
      <div className="-mx-4 mt-2">
        <Row icon={<Campaign />} title={t('Novità')} hint={t('Cosa è cambiato negli ultimi aggiornamenti')} onClick={() => setWhatsNew('all')} />
        <Row icon={<Help />} title={t('Guida all\'uso')} hint={t('Cosa fa Meal Duo e come funziona')} testid="guide-link" href={`${import.meta.env.BASE_URL}info.html${lang() === 'en' ? '#en' : ''}`} />
        <Row icon={<AddHome />} title={t('Aggiungi alla schermata Home')} hint={t('Come installare l\'app sul telefono')} onClick={() => setInstall(true)} />
        <Row icon={<Link />} title={t('Le app Duo')} hint={t('Zenitsu, Mochi e le loro app, su duoapps.it')} testid="duoapps-link" href={DUOAPPS_URL} />
      </div>
      <div className="-mx-4 mt-2 border-t border-outline-variant px-4 pt-4" data-testid="app-author">
        <p className="text-body-medium text-on-surface-variant">{t('Creata da')}</p>
        <p className="text-body-large">{AUTHOR}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {ABOUT_LINKS.map((l) => <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" aria-label={`${l.label} · ${AUTHOR}`} className="btn btn-tonal state"><BrandIcon id={l.id} />{l.label}</a>)}
        </div>
      </div>
      <InstallSheet open={install} onClose={() => setInstall(false)} />
    </div>
  )
}
