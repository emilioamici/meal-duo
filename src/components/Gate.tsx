import { MascotImg } from './Mascots'
import { ConnectFlow } from './ConnectSheet'
import { t } from '../i18n'
import { ISSUES_URL } from '../lib/version'

/**
 * Schermata iniziale (come in MoneyDuo): accesso con Google, poi la famiglia viene trovata e collegata in automatico (o se ne crea una).
 * `reconnect`: sessione scaduta con una famiglia già collegata, la schermata copre l'app finché non si rientra.
 */
export function Gate({ reconnect = false, onLocal }: { reconnect?: boolean; onLocal?: () => void }) {
  return (
    <>
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10 pt-safe">
        <div className="mb-8 text-center">
          <MascotImg kind="pair-table" className="mx-auto mb-3 w-48" />
          <h1 className="text-display-small">Meal <span className="text-primary">Duo</span></h1>
          <p className="mt-2 text-body-medium text-on-surface-variant">{t('Piani alimentari e spesa di famiglia, nel tuo Google Drive.')}</p>
        </div>
        <div className="card card-elevated p-6">
          <ConnectFlow active reconnect={reconnect} allowLocal={!reconnect} onClose={onLocal ?? (() => undefined)} />
        </div>
        <p className="mt-6 text-center text-body-small text-on-surface-variant">{t('I dati restano nel Drive del proprietario e in questo browser. Il server della famiglia (il tuo Cloudflare Worker) li fa solo transitare per gli invitati e non li conserva.')}{' '}<a className="font-medium text-primary underline" href={import.meta.env.BASE_URL + 'privacy.html'}>{t('Informativa sulla privacy')}</a> · <a className="font-medium text-primary underline" href={import.meta.env.BASE_URL + 'termini.html'}>{t('Condizioni d’uso')}</a> · <a className="font-medium text-primary underline" href={ISSUES_URL} target="_blank" rel="noopener noreferrer">{t('Contatti e segnalazioni')}</a></p>
      </div>
    </>
  )
}
