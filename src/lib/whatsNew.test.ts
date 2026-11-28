import { describe, expect, it } from 'vitest'
import { releasesToShow } from './whatsNew'
import { compareVersions } from './version'
import type { Release } from '../data/releases'

const R = (version: string): Release => ({ version, date: '2026-11-28', title: { it: 'T', en: 'T' }, items: [{ it: 'x', en: 'x' }] })
const all = ['1.0.31', '1.0.30', '1.0.29', '1.0.28', '1.0.27', '1.0.26', '1.0.25', '1.0.10'].map(R)

describe('compareVersions', () => {
  it('confronta numericamente, non come testo', () => {
    expect(compareVersions('1.0.29', '1.0.9')).toBeGreaterThan(0)
    expect(compareVersions('1.0.28', '1.0.29')).toBeLessThan(0)
    expect(compareVersions('1.0.29', '1.0.29')).toBe(0)
    expect(compareVersions('2.0.0', '1.9.99')).toBeGreaterThan(0)
  })
})

describe('releasesToShow', () => {
  it('chi aveva visto la 1.0.28 e ora è alla 1.0.30 vede la 29 e la 30, dalla più recente', () => {
    expect(releasesToShow('1.0.28', '1.0.30', all).map((r) => r.version)).toEqual(['1.0.30', '1.0.29'])
  })
  it('mai visto nulla: solo l\'ultima in uso; versioni future non ancora in uso non compaiono', () => {
    expect(releasesToShow(null, '1.0.30', all).map((r) => r.version)).toEqual(['1.0.30'])
  })
  it('già aggiornato: niente; tanti salti: al massimo 5', () => {
    expect(releasesToShow('1.0.30', '1.0.30', all)).toEqual([])
    expect(releasesToShow('1.0.0', '1.0.31', all)).toHaveLength(5)
  })
})
