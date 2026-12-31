/** Versione dell'app (1.0.N, da package.json) e confronto tra versioni. */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'

const parts = (v: string): number[] => v.split('.').map((x) => Number.parseInt(x, 10) || 0)

/** <0 se a è più vecchia di b, 0 se uguali, >0 se più nuova. */
export function compareVersions(a: string, b: string): number {
  const x = parts(a), y = parts(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d) return d
  }
  return 0
}

/** Contatto per privacy e segnalazioni: la pagina delle issue su GitHub (lo stesso indicato in privacy.html). */
export const ISSUES_URL = 'https://github.com/emilioamici/meal-duo/issues'

/** Pagina iniziale delle app Duo (Zenitsu, Mochi e le loro app), aperta da Impostazioni → Info sull'app. */
export const DUOAPPS_URL = 'https://duoapps.it'

/** Chi ha creato l'app e dove trovarlo: gli stessi riferimenti delle altre app Duo e di info.html. */
export const AUTHOR = 'Emilio Amici'
export type AboutLinkId = 'linkedin' | 'instagram' | 'github'
export const ABOUT_LINKS: { id: AboutLinkId; label: string; url: string }[] = [
  { id: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/in/emilioamici' },
  { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/emilioamici' },
  { id: 'github', label: 'GitHub', url: 'https://github.com/emilioamici' },
]
