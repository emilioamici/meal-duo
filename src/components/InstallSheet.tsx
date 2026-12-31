import { useState, type ReactNode } from 'react'
import { t } from '../i18n'
import { detectPlatform, isInstalled, type Platform } from '../lib/platform'
import { AddHome, Check, Download, IosShare, MoreVert, OpenInNew } from './icons'
import { Segmented, Sheet } from './ui'

function Step({ n, icon, children }: { n: number; icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-4">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary-container text-label-large text-on-secondary-container">{n}</span>
      <span className="min-w-0 flex-1 pt-1 text-body-large">{children}</span>
      <span className="mt-1 text-primary">{icon}</span>
    </li>
  )
}

/** Impostazioni → Info sull'app → «Aggiungi alla schermata Home»: i passi cambiano con il dispositivo. */
export function InstallSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [platform, setPlatform] = useState<Platform>(() => detectPlatform(navigator.userAgent, navigator.maxTouchPoints))
  return (
    <Sheet open={open} onClose={onClose} title={t('Aggiungi alla schermata Home')} footer={<button className="sheet-action state" onClick={onClose}>{t('Ho capito')}</button>}>
      <div className="space-y-4 pt-2" data-testid="install-guide">
        {isInstalled() && <p className="flex items-center gap-2 text-body-medium text-primary"><Check size={20} />{t('Fatto: stai già usando Meal Duo dalla schermata Home.')}</p>}
        <Segmented label={t('Dispositivo')} value={platform} onChange={setPlatform} options={[{ id: 'ios', label: 'iPhone' }, { id: 'android', label: 'Android' }, { id: 'desktop', label: t('Computer') }]} />
        {platform === 'ios' && (
          <ol className="space-y-4">
            <Step n={1} icon={<OpenInNew />}>{t('Apri Meal Duo in Safari (non dentro un\'altra app come Mail o WhatsApp).')}</Step>
            <Step n={2} icon={<IosShare />}>{t('Tocca il tasto Condividi: il quadrato con la freccia verso l\'alto.')}</Step>
            <Step n={3} icon={<AddHome />}>{t('Scorri il menu e tocca «Aggiungi alla schermata Home».')}</Step>
            <Step n={4} icon={<Check />}>{t('Tocca «Aggiungi» in alto a destra. L\'icona di Meal Duo compare tra le tue app.')}</Step>
          </ol>
        )}
        {platform === 'android' && (
          <ol className="space-y-4">
            <Step n={1} icon={<OpenInNew />}>{t('Apri Meal Duo in Chrome.')}</Step>
            <Step n={2} icon={<MoreVert />}>{t('Tocca il menu ⋮ in alto a destra.')}</Step>
            <Step n={3} icon={<AddHome />}>{t('Tocca «Installa app» (o «Aggiungi a schermata Home») e conferma.')}</Step>
          </ol>
        )}
        {platform === 'desktop' && (
          <ol className="space-y-4">
            <Step n={1} icon={<OpenInNew />}>{t('Apri Meal Duo in Chrome o Edge.')}</Step>
            <Step n={2} icon={<Download />}>{t('Fai clic sull\'icona «Installa» nella barra dell\'indirizzo, oppure sul menu ⋮ → «Installa Meal Duo».')}</Step>
          </ol>
        )}
        <p className="text-body-medium text-on-surface-variant">{platform === 'ios' ? t('Aprila sempre da quell\'icona: è a tutto schermo e può mandarti le notifiche (serve iOS 16.4 o successivo).') : t('Poi aprila da quell\'icona: è in una finestra tutta sua, senza le barre del browser.')}</p>
      </div>
    </Sheet>
  )
}
