import { useState } from 'react'
import { Chip } from './ui'
import { THEME_NAME, getTheme, setTheme, type Theme } from '../lib/theme'
import { MascotImg } from './Mascots'
import { LANG_NAME, getLangPref, setLangPref, t, useLang, type LangPref } from '../i18n'

const OPTIONS: Array<{ id: Theme; hint: string }> = [
  { id: 'light', hint: 'Chiara, bianca e arancio come il gatto bianco e arancione' },
  { id: 'dark', hint: 'Scura, nera e grigia come il gatto grigio scuro' },
  { id: 'auto', hint: 'Segue la modalità del telefono' },
]

/** Scelta del tema (Mochi chiaro, Zenitsu scuro, automatico) e della lingua: stessa scheda di Clean Duo. */
export function AppearanceCard({ onChange }: { onChange?: () => void }) {
  useLang()
  const [theme, setT] = useState<Theme>(getTheme)
  const [langPref, setLang] = useState<LangPref>(getLangPref)
  return (
    <>
      <div role="radiogroup" aria-label={t('Tema dell\'app')} className="space-y-2">
        {OPTIONS.map((o) => {
          const on = theme === o.id
          return (
            <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => { setT(o.id); setTheme(o.id); onChange?.() }}
              className={`state flex w-full items-center gap-4 rounded-md px-3 py-2 text-left ${on ? 'bg-secondary-container text-on-secondary-container' : ''}`}>
              <span className="radio-dot" />
              {/* anteprima con i colori veri dei due schemi (data-md-scheme) */}
              <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md">
                {o.id !== 'dark' && <span data-md-scheme="light" className="absolute inset-0 bg-surface-container-high" />}
                {o.id !== 'light' && <span data-md-scheme="dark" className="absolute inset-0 bg-surface-container-high" style={o.id === 'auto' ? { clipPath: 'polygon(100% 0, 100% 100%, 0 100%)' } : undefined} />}
                {o.id === 'auto' ? <MascotImg kind="pair" className="relative h-10 w-auto" /> : <MascotImg kind={o.id === 'dark' ? 'zenitsu' : 'mochi'} className="relative h-12 w-auto" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body-large">{t(THEME_NAME[o.id])}</span>
                <span className="block text-body-medium">{t(o.hint)}</span>
              </span>
            </button>
          )
        })}
      </div>
      <p className="label">{t('Lingua')}</p>
      <div role="radiogroup" aria-label={t('Lingua')} className="flex flex-wrap gap-2">
        {(['auto', 'it', 'en'] as LangPref[]).map((id) => (
          <Chip key={id} role="radio" aria-checked={langPref === id} onClick={() => { setLangPref(id); setLang(id); onChange?.() }}
            selected={langPref === id}>{id === 'auto' ? t('Automatico') : LANG_NAME[id]}</Chip>
        ))}
      </div>
    </>
  )
}
