import { describe, expect, it } from 'vitest'
import { findCanonical, findDuplicatePairs, findExact, guessCategory, normalizeName, searchFoods } from './foodMatch'
import type { FoodCatalogItem } from '../types'
import { fixtureDb } from '../test-helpers'
import { ensureFood, keepBoth } from '../services/dbOps'
import { parseDb } from '../services/dbSchema'
import { mergeDatabases } from '../services/merge'

const f = (id: string, name: string, aliases?: string[]): FoodCatalogItem => ({ id, name, unit: 'g', category: 'Dispensa', updatedAt: '', aliases })
const cat = [f('1', 'Petto di pollo'), f('2', 'Riso basmati'), f('3', 'Olio EVO'), f('4', 'Uova'), f('5', 'Pomodori'), f('6', 'Cosce di pollo'), f('7', 'Yogurt greco', ['yogurt'])]

describe('normalizeName', () => {
  it('ignora maiuscole, accenti e punteggiatura', () => {
    expect(normalizeName('  Caffè  d\'orzo! ')).toBe('caffe d orzo')
  })
})

describe('searchFoods (autocompletamento)', () => {
  it('"pollo" trova tutti gli alimenti con pollo', () => {
    expect(searchFoods(cat, 'pollo').map((x) => x.name).sort()).toEqual(['Cosce di pollo', 'Petto di pollo'])
  })
  it('case-insensitive e per prefisso', () => {
    expect(searchFoods(cat, 'RIS')[0].name).toBe('Riso basmati')
    expect(searchFoods(cat, 'petto')[0].name).toBe('Petto di pollo')
  })
  it('tollera plurale/singolare e typo', () => {
    expect(searchFoods(cat, 'pomodoro')[0].name).toBe('Pomodori')
    expect(searchFoods(cat, 'uovo')[0].name).toBe('Uova')
    expect(searchFoods(cat, 'basmatti')[0]?.name).toBe('Riso basmati')
  })
  it('cerca anche negli alias', () => {
    expect(searchFoods(cat, 'yogurt')[0].name).toBe('Yogurt greco')
  })
  it('query vuota o senza match → nessun suggerimento; esclude i tombstone', () => {
    expect(searchFoods(cat, '')).toEqual([])
    expect(searchFoods(cat, 'zzzz')).toEqual([])
    expect(searchFoods([{ ...cat[0], deleted: true }], 'pollo')).toEqual([])
  })
})

describe('findCanonical (associazione sicura per l\'import)', () => {
  it('nome identico, ordine dei token e plurali', () => {
    expect(findCanonical(cat, 'riso BASMATI')?.id).toBe('2')
    expect(findCanonical(cat, 'basmati riso')?.id).toBe('2')
    expect(findCanonical(cat, 'pomodoro')?.id).toBe('5')
    expect(findCanonical(cat, 'uovo')?.id).toBe('4')
  })
  it('alias', () => expect(findCanonical(cat, 'Yogurt')?.id).toBe('7'))
  it('"pollo" è ambiguo (petto/cosce) → nessuna associazione automatica', () => {
    expect(findCanonical(cat, 'pollo')).toBeUndefined()
  })
  it('sottoinsieme univoco → associa ("basmati" → Riso basmati)', () => {
    expect(findCanonical(cat, 'basmati')?.id).toBe('2')
  })
  it('alimento davvero nuovo → undefined', () => expect(findCanonical(cat, 'Salmone')).toBeUndefined())
})

describe('duplicati e categorie', () => {
  it('suggerisce coppie di probabili duplicati', () => {
    const pairs = findDuplicatePairs([f('a', 'Pollo'), f('b', 'Petto di pollo'), f('c', 'Riso')])
    expect(pairs).toHaveLength(1)
    expect(pairs[0].map((x) => x.id).sort()).toEqual(['a', 'b'])
  })
  it('indovina la categoria', () => {
    expect(guessCategory('Petto di pollo')).toBe('Carne e pesce')
    expect(guessCategory('Zucchine')).toBe('Frutta e verdura')
    expect(guessCategory('Parmigiano Reggiano')).toBe('Latticini e uova')
    expect(guessCategory('Riso basmati')).toBe('Pane, pasta e cereali')
    expect(guessCategory('Olio EVO')).toBe('Dispensa')
  })
})

describe('«sono diversi: tieni entrambi»', () => {
  const foods = (): FoodCatalogItem[] => ['Salmone', 'Salmone affumicato', 'Riso', 'Farina di riso'].map((name, i) => ({ id: `f${i}`, name, unit: 'g', category: 'Dispensa', updatedAt: '2026-01-01T00:00:00.000Z' }))
  it('la coppia segnata come diversa non viene più proposta, le altre sì', () => {
    const db = { ...fixtureDb(), foodCatalog: foods() }
    expect(findDuplicatePairs(db.foodCatalog).map(([a, b]) => `${a.name}|${b.name}`)).toEqual(['Salmone|Salmone affumicato', 'Riso|Farina di riso'])
    const out = keepBoth(db, 'f0', 'f1')
    expect(findDuplicatePairs(out.foodCatalog).map(([a, b]) => `${a.name}|${b.name}`)).toEqual(['Riso|Farina di riso'])
    expect(out.foodCatalog.filter((f) => !f.deleted)).toHaveLength(4) // nessun alimento viene toccato
  })
  it('vale in entrambi i sensi, sopravvive a parseDb e al merge tra dispositivi', () => {
    const db = keepBoth({ ...fixtureDb(), foodCatalog: foods() }, 'f1', 'f0')
    expect(findDuplicatePairs(parseDb(JSON.parse(JSON.stringify(db))).foodCatalog).map(([a]) => a.name)).toEqual(['Riso'])
    expect(findDuplicatePairs(mergeDatabases(db, { ...db, foodCatalog: foods() }).foodCatalog)).toHaveLength(1)
  })
})

describe('inserimento a mano: un nome nuovo resta nuovo', () => {
  const mk = (): FoodCatalogItem[] => [
    { id: 'c1', name: 'Caffè e latte di avena', unit: 'ml', category: 'Latticini e uova', updatedAt: '' },
    { id: 'c2', name: 'Petto di pollo', unit: 'g', category: 'Carne e pesce', updatedAt: '', aliases: ['pollo arrosto'] },
  ]
  it('findExact: solo nome o sinonimo identici (maiuscole e accenti non contano)', () => {
    expect(findExact(mk(), 'caffe e LATTE di avena')?.id).toBe('c1')
    expect(findExact(mk(), 'Pollo arrosto')?.id).toBe('c2')
    expect(findExact(mk(), 'Caffè')).toBeUndefined()          // contenuto in un altro nome: non basta
    expect(findExact(mk(), 'Pollo')).toBeUndefined()
    expect(findExact(mk(), 'Latte di avena caffè e')).toBeUndefined() // stessi token in altro ordine: per l'import sì, a mano no
  })
  it('ensureFood a mano crea «Caffè» invece di riusare «Caffè e latte di avena»; l\'import continua ad abbinare', () => {
    const db = { ...fixtureDb(), foodCatalog: mk() }
    const manual = ensureFood(db, 'Caffè', 'ml', undefined, { exact: true })
    expect(manual.created).toBe(true); expect(manual.food.name).toBe('Caffè'); expect(manual.db.foodCatalog).toHaveLength(3)
    const same = ensureFood(manual.db, 'caffè', 'ml', undefined, { exact: true })
    expect(same.created).toBe(false); expect(same.food.id).toBe(manual.food.id)           // il secondo «caffè» riusa quello appena creato
    expect(ensureFood(db, 'Caffè e latte di avena', 'ml', undefined, { exact: true }).created).toBe(false)
    expect(ensureFood({ ...db, foodCatalog: [mk()[1]] }, 'Pollo', 'g').food.id).toBe('c2')  // import: «Pollo» → unico «Petto di pollo»
  })
})
