// Genera src/styles/md-tokens.css: palette tonali (md.ref) e ruoli di colore (md.sys) di Material 3 a partire dal colore seme.
// Uso: npm run theme. Per cambiare colore basta cambiare SEED e rilanciare: i componenti usano solo i ruoli.
import { writeFileSync } from 'node:fs'
import { createServer } from 'vite'

const SEED = '#C55300' // arancio di Meal Duo

// la libreria di Google ha import senza estensione: la carica Vite, che li risolve
const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error', ssr: { noExternal: true }, optimizeDeps: { noDiscovery: true } })
const { argbFromHex, hexFromArgb, Hct, SchemeVibrant, TonalPalette, Blend } = await vite.ssrLoadModule('@material/material-color-utilities')
await vite.close()

const hct = Hct.fromInt(argbFromHex(SEED))
const base = new SchemeVibrant(hct, false, 0)
const P = {
  primary: base.primaryPalette, secondary: base.secondaryPalette, tertiary: base.tertiaryPalette,
  neutral: base.neutralPalette, 'neutral-variant': base.neutralVariantPalette, error: TonalPalette.fromHueAndChroma(25, 84),
}
const GRAY = TonalPalette.fromHueAndChroma(0, 0) // tema scuro: superfici senza tinta (nero neutro, non marrone)
const GREEN = TonalPalette.fromInt(Blend.harmonize(argbFromHex('#1E8E3E'), argbFromHex(SEED))) // colore esteso «fatto / sincronizzato»
const TONES = [0, 4, 6, 10, 12, 17, 20, 22, 24, 30, 40, 50, 60, 70, 80, 87, 90, 92, 94, 95, 96, 98, 99, 100]
const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const hex = (p, t) => hexFromArgb(p.tone(t))

const ROLES = ['primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer', 'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer',
  'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer', 'error', 'onError', 'errorContainer', 'onErrorContainer',
  'surface', 'surfaceDim', 'surfaceBright', 'surfaceContainerLowest', 'surfaceContainerLow', 'surfaceContainer', 'surfaceContainerHigh', 'surfaceContainerHighest',
  'onSurface', 'onSurfaceVariant', 'outline', 'outlineVariant', 'inverseSurface', 'inverseOnSurface', 'inversePrimary', 'shadow', 'scrim']

function roles(dark, contrast) {
  const s = new SchemeVibrant(hct, dark, contrast)
  const r = Object.fromEntries(ROLES.map((k) => [kebab(k), hexFromArgb(s[k])]))
  const more = contrast > 0
  if (dark) {
    // stessi toni di M3, ma su palette neutra: superfici, testo, contorni e contenitori secondari e terziari
    const tone = (k) => Hct.fromInt(argbFromHex(r[k])).tone
    for (const k of Object.keys(r)) if (/surface|outline|^(on-)?secondary|^tertiary-container/.test(k)) r[k] = hex(GRAY, tone(k))
  }
  // contenitore primario (FAB, badge) nell'arancio pieno del marchio in entrambi i temi, come in Money Duo
  if (!more) { r['primary-container'] = SEED.toLowerCase(); r['on-primary-container'] = '#ffffff' }
  const g = (l, d) => hex(GREEN, dark ? d : l)
  r.success = more ? g(25, 90) : g(40, 80); r['on-success'] = more ? g(100, 0) : g(100, 20)
  r['success-container'] = more ? g(30, 80) : g(90, 30); r['on-success-container'] = more ? g(100, 0) : g(10, 90)
  return r
}
const block = (r, pad) => Object.entries(r).map(([k, v]) => `${pad}--md-sys-color-${k}: ${v};`).join('\n')

const L = roles(false, 0), D = roles(true, 0), LC = roles(false, 1), DC = roles(true, 1)
const css = `/* GENERATO da scripts/generate_theme.mjs (npm run theme): non modificare a mano. Colore seme ${SEED}, schema «vibrant» di Material 3. */

/* ---------- Palette tonali (md.ref) ---------- */
:root {
${Object.entries({ ...P, 'neutral-dark': GRAY }).map(([n, p]) => `  ${TONES.map((t) => `--md-ref-palette-${n}${t}: ${hex(p, t)};`).join(' ')}`).join('\n')}
}

/* ---------- Ruoli di colore (md.sys): chiaro. [data-md-scheme] applica uno schema a una sola parte della pagina (anteprime del tema) ---------- */
:root, [data-md-scheme='light'] {
  color-scheme: light;
${block(L, '  ')}
}

/* ---------- Scuro: scelto dal sistema… ---------- */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) {
    color-scheme: dark;
${block(D, '    ')}
  }
}
/* ---------- …oppure dall'app ---------- */
:root[data-theme='dark'], [data-md-scheme='dark'] {
  color-scheme: dark;
${block(D, '  ')}
}

/* ---------- «Aumenta contrasto» del sistema ---------- */
@media (prefers-contrast: more) {
  :root {
${block(LC, '    ')}
  }
  :root[data-theme='dark'] {
${block(DC, '    ')}
  }
}
@media (prefers-contrast: more) and (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) {
${block(DC, '    ')}
  }
}
`
writeFileSync(new URL('../src/styles/md-tokens.css', import.meta.url), css)
console.log(`src/styles/md-tokens.css: superficie chiara ${L.surface}, scura ${D.surface}`)
