import { describe, expect, it } from 'vitest'
import { fixtureDb } from '../test-helpers'
import type { AppDatabase } from '../types'
import {
  addExtraDose, adherence, deleteSupplement, dosesOn, intakesOf, isLow, lastIntake, saveSupplement, setDoseTaken, stockLeft, suppReminderRules, supplementsOf, undoIntake,
} from './supplements'
import { mergeDatabases } from './merge'
import { parseDb } from './dbSchema'

const base = () => {
  const r = saveSupplement(fixtureDb(), 'a', { name: 'Vitamina D', dose: '1 compressa', times: ['20:00', '08:00'], days: [], remind: true, stockNow: 10, lowAt: 3 })
  return { db: { ...r.db, supplements: { ...r.db.supplements, [r.supplement.id]: { ...r.supplement, since: '2026-12-01' } } }, s: { ...r.supplement, since: '2026-12-01' } }
}

describe('integratori', () => {
  it('orari ordinati, dosi del giorno, giorni della settimana e pausa', () => {
    const { db, s } = base()
    expect(s.times).toEqual(['08:00', '20:00'])
    expect(dosesOn(db, 'a', '2026-12-16').map((d) => [d.time, d.slot, d.taken])).toEqual([['08:00', '0', false], ['20:00', '1', false]])
    expect(dosesOn(db, 'b', '2026-12-16')).toEqual([])
    expect(dosesOn(db, 'a', '2026-11-30')).toEqual([]) // prima di iniziare
    const onlyMon = saveSupplement(db, 'a', { ...s, days: [0] }, s.id).db
    expect(dosesOn(onlyMon, 'a', '2026-12-14')).toHaveLength(2)  // lunedì
    expect(dosesOn(onlyMon, 'a', '2026-12-16')).toHaveLength(0)  // mercoledì
    const paused = saveSupplement(db, 'a', { ...s, paused: true }, s.id).db
    expect(dosesOn(paused, 'a', '2026-12-16')).toHaveLength(0)
    expect(suppReminderRules(paused, 'a')).toEqual([])
  })
  it('registra quando è stato preso, si annulla, e lo storico ricorda ora e data', () => {
    const { db: d0, s } = base()
    let db = setDoseTaken(d0, s, '2026-12-16', '0', true, '2026-12-16T07:12:00.000Z')
    expect(dosesOn(db, 'a', '2026-12-16')[0]).toMatchObject({ taken: true, log: { takenAt: '2026-12-16T07:12:00.000Z' } })
    db = addExtraDose(db, s, '2026-12-16T15:00:00.000Z', '2026-12-16')
    expect(intakesOf(db, s.id).map((l) => l.takenAt)).toEqual(['2026-12-16T15:00:00.000Z', '2026-12-16T07:12:00.000Z'])
    expect(lastIntake(db, s.id)?.slot).toMatch(/^x/)
    db = undoIntake(db, lastIntake(db, s.id)!.key)
    expect(intakesOf(db, s.id)).toHaveLength(1)
    db = setDoseTaken(db, s, '2026-12-16', '0', false)
    expect(dosesOn(db, 'a', '2026-12-16')[0].taken).toBe(false)
    expect(intakesOf(db, s.id)).toHaveLength(0)
  })
  it('scorte: dosi contate meno quelle prese dopo; avviso sotto la soglia; ricontare riparte da lì', () => {
    const { db: b0, s: s0 } = base()
    const s = { ...s0, stockAt: '2026-12-01T00:00:00.000Z' }
    const after = '2026-12-10T08:00:00.000Z'
    let db: AppDatabase = { ...b0, supplements: { [s.id]: s } }
    for (let i = 0; i < 7; i++) db = addExtraDose(db, s, new Date(Date.parse(after) + i * 1000).toISOString())
    expect(stockLeft(db, s)).toBe(3)
    expect(isLow(db, s)).toBe(true)
    const r = saveSupplement(db, 'a', { ...s, stockNow: 30 }, s.id)
    expect(stockLeft(r.db, r.supplement)).toBe(30)
    expect(isLow(r.db, r.supplement)).toBe(false)
    const untracked = saveSupplement(r.db, 'a', { ...s, stockNow: null }, s.id)
    expect(stockLeft(untracked.db, untracked.supplement)).toBeNull()
  })
  it('quante volte è stato preso negli ultimi giorni (solo le dosi previste)', () => {
    const { db: d0, s } = base()
    let db = setDoseTaken(d0, s, '2026-12-16', '0', true)
    db = setDoseTaken(db, s, '2026-12-15', '1', true)
    expect(adherence(db, s, 7, '2026-12-16')).toEqual({ due: 14, taken: 2 })
    expect(adherence(db, s, 30, '2026-12-03')).toEqual({ due: 6, taken: 0 }) // dal 1° dicembre
  })
  it('promemoria: una regola per orario, solo se acceso; cancellato = sparisce', () => {
    const { db, s } = base()
    expect(suppReminderRules(db, 'a').map((r) => [r.time, r.slot, r.name, r.dose])).toEqual([['08:00', '0', 'Vitamina D', '1 compressa'], ['20:00', '1', 'Vitamina D', '1 compressa']])
    expect(suppReminderRules(db, 'a').every((r) => /^[\w-]{2,40}$/.test(r.id))).toBe(true)
    expect(suppReminderRules(saveSupplement(db, 'a', { ...s, remind: false }, s.id).db, 'a')).toEqual([])
    expect(supplementsOf(deleteSupplement(db, s.id), 'a')).toEqual([])
    expect(saveSupplement(db, 'a', { ...s, times: [], remind: true }, s.id).supplement.remind).toBe(false) // senza orari niente promemoria
  })
  it('due dispositivi: le assunzioni si uniscono senza perdersi; il file si rilegge uguale', () => {
    const { db, s } = base()
    const x = setDoseTaken(db, s, '2026-12-16', '0', true, '2026-12-16T07:00:00.000Z')
    const y = setDoseTaken(db, s, '2026-12-16', '1', true, '2026-12-16T19:00:00.000Z')
    const m = mergeDatabases(x, y)
    expect(dosesOn(m, 'a', '2026-12-16').map((d) => d.taken)).toEqual([true, true])
    expect(mergeDatabases(y, x)).toEqual(m)
    const back = parseDb(JSON.parse(JSON.stringify(m)))
    expect(back.supplements).toEqual(m.supplements)
    expect(back.supplementLogs).toEqual(m.supplementLogs)
  })
  it('un file senza integratori (versioni precedenti) si legge con elenchi vuoti', () => {
    const { supplements, supplementLogs, ...old } = fixtureDb()
    void supplements; void supplementLogs
    const db = parseDb(old)
    expect(db.supplements).toEqual({}); expect(db.supplementLogs).toEqual({})
  })
})
