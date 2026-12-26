import { describe, expect, it } from 'vitest'
import { fixtureDb, put } from '../test-helpers'
import {
  addMealFromTemplate, applyMealTemplate, clearWeekPlan, copyDay, copyIntoWeek, copyMeal, deleteMealTemplate, liveMealTemplates,
  saveMealTemplate, setMealDone, setPlanMode,
} from './dbOps'
import { buildSharedDayMeals, dayPlan } from './planning'
import { parseDb } from './dbSchema'
import { mergeDatabases, sameState } from './merge'
import { currentWeekStart, shiftWeek } from '../lib/weeks'

describe('pasti salvati (mealTemplates)', () => {
  it('salva, applica con scala e crea un nuovo pasto dal modello, e sopravvive a parseDb + merge', () => {
    let db = put(fixtureDb(), 'a', 0, 'riso', 100, 'g', 2)
    db = put(db, 'a', 0, 'latte', 200, 'ml', 2)
    const pranzi = db.plans.a.days[0].meals[2].items
    db = saveMealTemplate(db, 'Pranzo veloce', pranzi)
    const tpls = liveMealTemplates(db)
    expect(tpls).toHaveLength(1)
    expect(tpls[0].name).toBe('Pranzo veloce')

    // applica con scala 1.5 su un nuovo pasto di martedì
    db = addMealFromTemplate(db, 'a', 1, tpls[0].id, 1.5)
    const added = db.plans.a.days[1].meals.at(-1)!
    expect(added.name).toBe('Pranzo veloce')
    expect(added.items.map((i) => i.quantity)).toEqual([150, 300])

    // applica dentro un pasto esistente
    const lunchId = db.plans.a.days[2].meals[2].id
    db = applyMealTemplate(db, 'a', 2, lunchId, tpls[0].id, 2)
    expect(db.plans.a.days[2].meals[2].items.map((i) => i.quantity)).toEqual([200, 400])

    // round-trip parseDb e merge
    const back = parseDb(JSON.parse(JSON.stringify(db)))
    expect(sameState(back, db)).toBe(true)
    const deleted = deleteMealTemplate(db, tpls[0].id)
    expect(liveMealTemplates(deleted)).toEqual([])
    expect(sameState(mergeDatabases(db, deleted), deleted)).toBe(true)
  })
})

describe('copia giorno e copia pasto tra membri', () => {
  it('copyDay può copiare su un altro membro e copyMeal sostituisce il pasto con lo stesso nome', () => {
    let db = put(fixtureDb(), 'a', 0, 'riso', 120, 'g', 2)
    // copia giorno 0 di Anna su giorno 0 di Bruno
    db = copyDay(db, 'a', 0, [0], currentWeekStart(), 'b')
    expect(db.plans.b.days[0].meals[2].items.map((i) => [i.foodId, i.quantity])).toEqual([['riso', 120]])

    // modifica pranzo di Anna e copia solo quel pasto sul mercoledì (day 2) di Bruno
    db = put(db, 'a', 0, 'uova', 2, 'pz', 2)
    const pranzoId = db.plans.a.days[0].meals[2].id
    db = copyMeal(db, 'a', 0, pranzoId, [2], currentWeekStart(), 'b')
    expect(db.plans.b.days[2].meals[2].items.map((i) => [i.foodId, i.quantity])).toEqual([['riso', 120], ['uova', 2]])
  })
})

describe('buildSharedDayMeals (Cuciniamo insieme)', () => {
  it('aggrega gli alimenti dello stesso pasto tra membri e traccia chi ha completato', () => {
    let db = put(fixtureDb(), 'a', 0, 'riso', 100, 'g', 2)
    db = put(db, 'b', 0, 'riso', 80, 'g', 2)
    db = put(db, 'b', 0, 'uova', 2, 'pz', 2)
    const week = currentWeekStart()
    const mealA = db.plans.a.days[0].meals[2].id
    db = setMealDone(db, 'a', 0, mealA, true, week)

    const shared = buildSharedDayMeals(db, week, 0)
    expect(shared).toHaveLength(1)
    expect(shared[0].name).toBe('Pranzo')
    expect(shared[0].members.map((m) => [m.memberId, m.done])).toEqual([['a', true], ['b', false]])
    expect(shared[0].items.map((i) => ({ name: i.name, total: i.total, unit: i.unit, per: i.perMember }))).toEqual([
      { name: 'Riso basmati', total: 180, unit: 'g', per: [{ memberId: 'a', quantity: 100 }, { memberId: 'b', quantity: 80 }] },
      { name: 'Uova', total: 2, unit: 'pz', per: [{ memberId: 'b', quantity: 2 }] },
    ])
  })
})

describe('clearWeekPlan', () => {
  it('svuota la settimana corrente e, con includeFuture, anche tutte le successive', () => {
    const w1 = currentWeekStart()
    const w2 = shiftWeek(w1, 1)
    const w0 = shiftWeek(w1, -1)
    let db = put(fixtureDb(), 'a', 0, 'riso', 100, 'g', 2)
    db = setPlanMode(db, 'a', 'weekly')
    db = copyIntoWeek(db, 'a', 'template', w0)
    db = copyIntoWeek(db, 'a', 'template', w1)
    db = copyIntoWeek(db, 'a', 'template', w2)

    // svuota solo w1
    const onlyW1 = clearWeekPlan(db, 'a', w1, false)
    expect(dayPlan(onlyW1, 'a', w1, 0)?.meals[2].items).toEqual([])
    expect(dayPlan(onlyW1, 'a', w2, 0)?.meals[2].items).toHaveLength(1)
    expect(dayPlan(onlyW1, 'a', w0, 0)?.meals[2].items).toHaveLength(1)

    // svuota w1 e tutte le successive (w2), lasciando intatta w0
    const withFuture = clearWeekPlan(db, 'a', w1, true)
    expect(dayPlan(withFuture, 'a', w1, 0)?.meals[2].items).toEqual([])
    expect(dayPlan(withFuture, 'a', w2, 0)?.meals[2].items).toEqual([])
    expect(dayPlan(withFuture, 'a', w0, 0)?.meals[2].items).toHaveLength(1)
  })
})
