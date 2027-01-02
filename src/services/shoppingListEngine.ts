/**
 * Motore di aggregazione della lista della spesa.
 *
 * Incrocia i piani settimanali dei membri, applicando i filtri (membri esclusi, giorni esclusi),
 * somma per alimento (foodId) nella stessa unità base (kg→g, l→ml …) e conserva il dettaglio per membro.
 * Funzioni pure: nessun accesso a rete, storage o DOM.
 */
import type {
  AppDatabase, DayIndex, DayPlan, ExtraItem, FoodCatalogItem, ShoppingCheck, ShoppingFilters, ShoppingLine,
} from '../types'
import { DAY_INDEXES } from '../types'
import { round2, toBase } from '../lib/units'
import { mealKey, pantryStock, stockKey } from './pantry'
import { dayPlan } from './planning'
import { currentWeekStart, dateOfDay, shiftWeek } from '../lib/weeks'

export const NO_FILTERS: ShoppingFilters = { excludedMemberIds: [], excludedDays: [] }

export function lineKey(foodId: string, baseUnit: string): string {
  return `${foodId}|${baseUnit}`
}

/** Spunte ed eliminazioni valgono per una settimana: la stessa riga può essere presa per questa e da comprare per la prossima. */
export function checkKey(key: string, weekStart: string): string {
  return `${key}|${weekStart}`
}

/** La spunta (o eliminazione) in vigore per quella riga in quella settimana; quelle di prima della 3.0.9 non hanno la settimana. */
function checkOf(db: AppDatabase, key: string, weekStart: string): ShoppingCheck | undefined {
  const c = db.shopping.checks[checkKey(key, weekStart)] ?? db.shopping.checks[key]
  return c && !c.deleted && c.updatedAt >= db.shopping.resetAt ? c : undefined
}

/** L'acquisto in dispensa che appartiene alla spunta della riga (undefined se si è spuntato senza aggiungere nulla). */
export function purchaseKeyOf(db: AppDatabase, key: string, weekStart: string = currentWeekStart()): string | undefined {
  const own = db.shopping.checks[checkKey(key, weekStart)]
  return own ? own.purchase : db.shopping.checks[key] ? `${key}|${db.shopping.resetAt}` : undefined
}

/** `key` è la chiave del record in `shopping.checks`. */
export function isChecked(db: AppDatabase, key: string): boolean {
  const c = db.shopping.checks[key]
  return !!c && !c.deleted && c.checked && c.updatedAt >= db.shopping.resetAt
}

/** Da non comprare: già presa, o coperta da ciò che c'è in dispensa. */
export const isSettled = (l: ShoppingLine): boolean => l.checked || l.toBuy <= 0

interface Need { foodId: string; unit: string; total: number; per: Map<string, number> }

/** Quanto serve in una settimana, riga per riga. I pasti completati non contano: il loro cibo è già uscito dalla dispensa. */
function weekNeeds(db: AppDatabase, filters: ShoppingFilters, weekStart: string): Map<string, Need> {
  const foods = new Set(db.foodCatalog.map((f) => f.id))
  const excludedMembers = new Set(filters.excludedMemberIds)
  const excludedDays = new Set<DayIndex>(filters.excludedDays)
  const acc = new Map<string, Need>()
  for (const member of db.members) {
    if (member.deleted || excludedMembers.has(member.id)) continue
    for (const d of DAY_INDEXES) {
      if (excludedDays.has(d)) continue
      const day: DayPlan | undefined = dayPlan(db, member.id, weekStart, d) // il piano che vale quella settimana (ricorrente, con la sua fine, o della singola settimana)
      if (!day) continue
      const date = dateOfDay(weekStart, d)
      for (const meal of day.meals) {
        const log = db.pantry.meals[mealKey(member.id, date, meal.id)]
        if (log?.done && !log.deleted) continue
        for (const item of meal.items) {
          if (!foods.has(item.foodId) || !(item.quantity > 0)) continue
          const base = toBase(item.quantity, item.unit)
          const key = lineKey(item.foodId, base.unit)
          let a = acc.get(key)
          if (!a) acc.set(key, (a = { foodId: item.foodId, unit: base.unit, total: 0, per: new Map() }))
          a.total += base.quantity
          a.per.set(member.id, (a.per.get(member.id) ?? 0) + base.quantity)
        }
      }
    }
  }
  return acc
}

/**
 * Righe della spesa, sempre ricalcolate da piano e dispensa: da comprare = quanto serve − quanto c'è. Una riga spuntata o eliminata
 * resta tale solo finché non manca più di quanto mancava in quel momento. Quelle eliminate restano fuori, salvo `includeHidden`.
 */
export function buildShoppingList(db: AppDatabase, filters: ShoppingFilters = NO_FILTERS, includeHidden = false, weekStart: string = currentWeekStart()): ShoppingLine[] {
  const foods = new Map<string, FoodCatalogItem>(db.foodCatalog.map((f) => [f.id, f]))
  const stock = pantryStock(db)
  // guardando una settimana futura, ciò che serve prima (a tutti, qualunque filtro) non è disponibile
  const before = new Map<string, number>()
  for (let w = currentWeekStart(); w < weekStart; w = shiftWeek(w, 1)) {
    for (const [key, n] of weekNeeds(db, NO_FILTERS, w)) before.set(key, (before.get(key) ?? 0) + n.total)
  }
  const memberOrder = new Map(db.members.map((m, i) => [m.id, i]))
  const lines: ShoppingLine[] = []
  for (const [key, a] of weekNeeds(db, filters, weekStart)) {
    const food = foods.get(a.foodId)!
    const inPantry = Math.max(0, round2(stock.get(stockKey(a.foodId, a.unit)) ?? 0))
    const reserved = Math.min(inPantry, round2(before.get(key) ?? 0))
    const toBuy = Math.max(0, round2(a.total - (inPantry - reserved)))
    const check = checkOf(db, key, weekStart)
    const holds = !!check && toBuy <= (check.gap ?? 0) + 1e-9
    lines.push({
      key,
      foodId: a.foodId,
      name: food.name,
      category: food.category,
      unit: a.unit,
      total: round2(a.total),
      perMember: [...a.per.entries()]
        .sort((x, y) => (memberOrder.get(x[0]) ?? 0) - (memberOrder.get(y[0]) ?? 0))
        .map(([memberId, quantity]) => ({ memberId, quantity: round2(quantity) })),
      inPantry,
      reserved,
      toBuy,
      checked: holds && check.checked,
      hidden: holds && check.hidden === true,
    })
  }
  return lines.filter((l) => includeHidden || !l.hidden).sort((x, y) => x.name.localeCompare(y.name, 'it') || x.unit.localeCompare(y.unit))
}

export function groupByCategory(lines: ShoppingLine[], categoryOrder?: string[]): { category: string; lines: ShoppingLine[] }[] {
  const order: string[] = []
  const map = new Map<string, ShoppingLine[]>()
  for (const l of lines) {
    if (!map.has(l.category)) { map.set(l.category, []); order.push(l.category) }
    map.get(l.category)!.push(l)
  }
  if (categoryOrder && categoryOrder.length > 0) {
    const rank = new Map(categoryOrder.map((c, i) => [c, i]))
    order.sort((a, b) => (rank.get(a) ?? 999) - (rank.get(b) ?? 999))
  }
  return order.map((category) => ({ category, lines: map.get(category)! }))
}

/** Trasforma un testo multilinea (es. incollato da WhatsApp/Note) in voci extra `{ name, quantity? }`. */
export function parseExtraLines(text: string): { name: string; quantity?: string }[] {
  const out: { name: string; quantity?: string }[] = []
  for (const raw of text.split(/\r?\n/)) {
    const cleaned = raw.replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, '').trim()
    if (!cleaned) continue
    // supporta «Nome · qta», «Nome — qta», «Nome - qta», «Nome x2»
    const sep = /^(.*?)\s*(?:·|—| - )\s*(.+)$/.exec(cleaned)
    if (sep && sep[1].trim()) {
      out.push({ name: sep[1].trim(), quantity: sep[2].trim() || undefined })
      continue
    }
    const mult = /^(.*?)\s+[x×](\d+(?:[.,]\d+)?(?:\s*\w+)?)$/i.exec(cleaned)
    if (mult && mult[1].trim()) {
      out.push({ name: mult[1].trim(), quantity: `x${mult[2].trim()}` })
      continue
    }
    out.push({ name: cleaned })
  }
  return out
}

export function liveExtras(db: AppDatabase): ExtraItem[] {
  return db.shopping.extras.filter((e) => !e.deleted)
}

export function extraChecked(db: AppDatabase, e: ExtraItem): boolean {
  return e.checked && e.updatedAt >= db.shopping.resetAt
}

export interface ShoppingProgress { done: number; total: number; pct: number }

export function shoppingProgress(db: AppDatabase, lines: ShoppingLine[]): ShoppingProgress {
  const extras = liveExtras(db)
  const total = lines.length + extras.length
  const done = lines.filter(isSettled).length + extras.filter((e) => extraChecked(db, e)).length
  return { done, total, pct: total === 0 ? 0 : Math.round((done / total) * 100) }
}

/** Totali di un giorno (per la card di riepilogo "Oggi"). */
export function dayTotals(day: DayPlan | undefined): { foods: number; grams: number; ml: number; pieces: number } {
  let foods = 0, grams = 0, ml = 0, pieces = 0
  for (const meal of day?.meals ?? []) {
    for (const it of meal.items) {
      foods++
      const b = toBase(it.quantity, it.unit)
      if (b.unit === 'g') grams += b.quantity
      else if (b.unit === 'ml') ml += b.quantity
      else if (b.unit === 'pz') pieces += b.quantity
    }
  }
  return { foods, grams: round2(grams), ml: round2(ml), pieces: round2(pieces) }
}
