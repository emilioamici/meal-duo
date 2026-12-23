export type Theme = 'auto' | 'light' | 'dark'
/** Nomi mostrati (passano da t()): Mochi = tema chiaro, Zenitsu = tema scuro. */
export const THEME_NAME: Record<Theme, string> = { auto: 'Automatico', light: 'Mochi (Chiaro)', dark: 'Zenitsu (Scuro)' }
export const THEME_COLOR = { light: '#fff8f6', dark: '#131313' } // = --md-sys-color-surface dei due temi (lo controlla src/styles/tokens.test.ts)
const KEY = 'mealduo:theme'

export function applyTheme(t: Theme): void {
  const root = document.documentElement
  if (t === 'auto') delete root.dataset.theme
  else root.dataset.theme = t
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    const mode = (m.media || '').includes('dark') ? 'dark' : 'light'
    m.content = t === 'auto' ? THEME_COLOR[mode] : THEME_COLOR[t]
  })
}

export function getTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY)
    return t === 'light' || t === 'dark' ? t : 'auto'
  } catch { return 'auto' }
}

export function setTheme(t: Theme): void {
  try { if (t === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t) } catch { /* ignore */ }
  applyTheme(t)
}
