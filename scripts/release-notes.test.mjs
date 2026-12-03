import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { releaseNotes } from './release-notes.mjs'

const r = { version: '1.0.9', date: '2026-12-03', title: { it: 'Titolo', en: 'Title' }, items: [{ it: 'Uno', en: 'One' }, { it: 'Due', en: 'Two' }] }

describe('note di rilascio', () => {
  it('Markdown con italiano e inglese', () => {
    const md = releaseNotes(r)
    expect(md).toContain('## Titolo · Title')
    expect(md).toContain('### Italiano\n- Uno\n- Due')
    expect(md).toContain('### English\n- One\n- Two')
  })
  it('lo script legge davvero releases.ts per la versione di package.json', () => {
    const out = execFileSync('node', ['scripts/release-notes.mjs'], { encoding: 'utf8' })
    expect(out).toMatch(/^## .+ · .+/)
    expect(out).toContain('### Italiano')
  })
  it('versione inesistente: errore', () => {
    expect(() => execFileSync('node', ['scripts/release-notes.mjs', '0.0.0'], { stdio: 'pipe' })).toThrow()
  })
})
