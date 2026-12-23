import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RELEASES } from './releases'
import { APP_VERSION, compareVersions } from '../lib/version'

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }

describe('versioni e novità', () => {
  it('package.json e la prima voce delle novità coincidono (ogni deploy aumenta la versione e racconta cosa cambia)', () => {
    expect(RELEASES[0].version).toBe(pkg.version)
    expect(APP_VERSION).toBe(pkg.version)
  })
  it('le versioni sono 2.0.N (la 3.x solo quando lo deciderà il proprietario), in ordine decrescente e senza doppioni', () => {
    for (const r of RELEASES) expect(r.version).toMatch(/^\d+\.\d+\.\d+$/)
    expect(pkg.version).toMatch(/^2\.0\.\d+$/) // da cambiare a mano, e solo quando lo decide il proprietario
    for (let i = 1; i < RELEASES.length; i++) expect(compareVersions(RELEASES[i - 1].version, RELEASES[i].version)).toBeGreaterThan(0)
  })
  it('ogni voce ha data, titolo e almeno una novità, in italiano e in inglese', () => {
    for (const r of RELEASES) {
      expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(Number.isNaN(Date.parse(r.date))).toBe(false)
      for (const x of [r.title, ...r.items]) { expect(x.it.trim().length).toBeGreaterThan(5); expect(x.en.trim().length).toBeGreaterThan(5) }
      expect(r.items.length).toBeGreaterThan(0)
    }
  })
})
