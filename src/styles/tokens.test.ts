import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { THEME_COLOR } from '../lib/theme'

const css = readFileSync('src/styles/md-tokens.css', 'utf8')

/** I ruoli di colore del primo blocco con quel selettore. */
function roles(selector: string): Record<string, string> {
  const start = css.indexOf(selector)
  const block = css.slice(start, css.indexOf('}', start))
  return Object.fromEntries([...block.matchAll(/--md-sys-color-([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2].toLowerCase()]))
}
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const SCHEMES = { light: roles(":root, [data-md-scheme='light'] {"), dark: roles(":root[data-theme='dark'], [data-md-scheme='dark'] {") }
const SURFACES = ['surface', 'surface-container-lowest', 'surface-container-low', 'surface-container', 'surface-container-high', 'surface-container-highest']
const ACCENTS = ['primary', 'secondary', 'tertiary', 'error', 'success']

describe.each(['light', 'dark'] as const)('token di colore, tema %s', (name) => {
  const c = SCHEMES[name]
  it('i testi hanno contrasto WCAG AA (4,5:1) su ogni sfondo su cui si usano', () => {
    const pairs = [
      ...SURFACES.flatMap((s) => [['on-surface', s], ['on-surface-variant', s]]),
      ...ACCENTS.flatMap((a) => [[`on-${a}`, a], [`on-${a}-container`, `${a}-container`]]),
      ...['primary', 'error'].flatMap((a) => SURFACES.map((s) => [a, s])),
      ['inverse-on-surface', 'inverse-surface'], ['inverse-primary', 'inverse-surface'],
    ]
    expect(pairs.filter(([a, b]) => !(contrast(c[a], c[b]) >= 4.5)).map(([a, b]) => `${a} / ${b}: ${contrast(c[a], c[b]).toFixed(2)}`)).toEqual([])
  })
  it('i bordi dei controlli (outline) hanno contrasto di almeno 3:1', () => {
    for (const s of ['surface', 'surface-container-low']) expect(contrast(c.outline, c[s])).toBeGreaterThanOrEqual(3)
  })
  it('la barra del browser ha il colore dello sfondo', () => {
    expect(THEME_COLOR[name]).toBe(c.surface)
    expect(readFileSync('index.html', 'utf8')).toContain(`content="${c.surface}" media="(prefers-color-scheme: ${name})"`)
  })
})

describe('tema scuro', () => {
  it('è nero neutro, senza tinta marrone', () => {
    const neutral = [...SURFACES, 'surface-dim', 'surface-bright', 'on-surface', 'on-surface-variant', 'outline', 'outline-variant', 'secondary-container']
    for (const r of neutral) expect(new Set(channels(SCHEMES.dark[r])).size, r).toBe(1)
  })
  it('è lo stesso con la modalità del telefono e con la scelta dall\'app', () => {
    expect(roles("@media (prefers-color-scheme: dark)")).toEqual(SCHEMES.dark)
  })
})

it('il manifest della PWA usa lo sfondo del tema chiaro', () => {
  expect(readFileSync('vite.config.ts', 'utf8')).toContain(`THEME_BG = '${SCHEMES.light.surface}'`)
})

// bianco e nero puri: l'iniziale sull'avatar, il cui sfondo è il colore scelto dal membro (un dato, non un token)
it('nessun colore scritto a mano nei componenti', () => {
  const files = import.meta.glob(['../components/*.tsx', '../views/*.tsx', '../App.tsx', '../index.css'], { eager: true, query: '?raw', import: 'default' }) as Record<string, string>
  const found = Object.entries(files).flatMap(([f, s]) => [...s.matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|rgba?\(/gi)].map((m) => `${f}: ${m[0]}`))
  expect(found.filter((x) => !/#(ffffff|000000)$/.test(x))).toEqual([])
})
