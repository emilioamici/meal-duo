/** Giorni della settimana: 0 = Lunedì … 6 = Domenica */
export type DayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6
export const DAY_INDEXES: DayIndex[] = [0, 1, 2, 3, 4, 5, 6]
export const DAY_SHORT = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'] as const
export const DAY_LONG = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'] as const

/** Ogni record unibile (merge last-write-wins) ha un `updatedAt` ISO e un eventuale `deleted` (tombstone). */
export interface Versioned {
  updatedAt: string
  deleted?: boolean
  /** id del membro che ha fatto l'ultima modifica (serve alle notifiche agli altri membri) */
  by?: string
}

export interface Member extends Versioned {
  id: string
  name: string
  /** colore HEX scelto dall'utente (vedi DESIGN_SYSTEM.md §1.6) */
  color: string
  email?: string
  /** primo accesso con l'account Google associato (finché manca, il membro risulta «Invitato») */
  joinedAt?: string
}

export type FoodCategory =
  | 'Frutta e verdura'
  | 'Carne e pesce'
  | 'Latticini e uova'
  | 'Pane, pasta e cereali'
  | 'Dispensa'
  | 'Surgelati e altro'

export interface FoodCatalogItem extends Versioned {
  id: string
  /** nome canonico mostrato ovunque */
  name: string
  /** unità di misura predefinita (es. g, ml, pz) */
  unit: string
  category: FoodCategory
  /** sinonimi che l'import / l'autocompletamento associano a questo alimento */
  aliases?: string[]
  /** varianti: altri alimenti del catalogo che lo sostituiscono con un fattore di conversione */
  variants?: FoodVariant[]
  /** alimenti che l'utente ha confermato essere diversi da questo (non si propongono più come duplicati) */
  distinct?: string[]
  /** soglia minima in dispensa (nell'unità del catalogo): sotto questa quantità viene segnalato come in esaurimento */
  minStock?: number
}

/** «`amount` di questo alimento = `variantAmount` dell'alimento `foodId`» (es. 100 g di pasta = 120 g di riso), ognuno nella propria unità del catalogo. */
export interface FoodVariant {
  foodId: string
  amount: number
  variantAmount: number
}

export interface MealItem {
  id: string
  foodId: string
  quantity: number
  unit: string
}

export interface Meal {
  id: string
  name: string
  items: MealItem[]
}

export interface DayPlan extends Versioned {
  meals: Meal[]
}

export interface WeeklyPlan extends Versioned {
  memberId: string
  /** sempre 7 elementi: Lunedì → Domenica */
  days: DayPlan[]
  /** solo nei piani di una singola settimana: vale anche se il piano del membro è ricorrente (import di date o di una settimana precisa) */
  override?: boolean
}

export interface ShoppingCheck extends Versioned {
  /** `${foodId}|${unitBase}|${lunedì della settimana}` (senza la settimana nelle spunte fatte prima della 3.0.9) */
  key: string
  checked: boolean
  /** riga eliminata dalla lista (swipe) per questa spesa; «Nuova spesa» la riporta */
  hidden?: boolean
  /** quanto mancava ancora quando si è scelto di spuntare o eliminare la riga: se poi manca di più (piano o dispensa cambiati), la riga torna da comprare */
  gap?: number
  /** acquisto in dispensa nato da questa spunta (chiave in `pantry.purchases`) */
  purchase?: string
}

export interface ExtraItem extends Versioned {
  id: string
  name: string
  quantity?: string
  checked: boolean
}

export interface ShoppingCheckState {
  checks: Record<string, ShoppingCheck>
  extras: ExtraItem[]
  /** ISO: spunte precedenti a questa data vengono ignorate ("Nuova spesa") */
  resetAt: string
}

/** Acquisto in dispensa: nasce dalla spunta di una riga della spesa (chiave `${lineKey}|${resetAt}`, poi `…|2`, `…|3` se la riga torna da comprare e si riprende), si annulla togliendo la spunta. */
export interface PantryPurchase extends Versioned {
  key: string
  foodId: string
  /** unità base (g, ml, pz …) */
  unit: string
  quantity: number
}

/** Correzione manuale della dispensa (quantità con segno). */
export interface PantryAdjustment extends Versioned {
  id: string
  foodId: string
  unit: string
  quantity: number
}

export interface ConsumedItem {
  foodId: string
  unit: string
  quantity: number
}

/** Pasto segnato come completato in una data precisa; conserva cosa è stato scalato dalla dispensa (per poterlo annullare). */
export interface MealLog extends Versioned {
  /** `${memberId}|${YYYY-MM-DD}|${mealId}` */
  key: string
  memberId: string
  date: string
  mealId: string
  done: boolean
  consumed: ConsumedItem[]
  /** alimenti che non erano (abbastanza) in dispensa */
  missing?: number
  /** nome del pasto e alimenti previsti al momento del completamento: servono allo storico («cosa ho mangiato»), che non deve dipendere dal piano di oggi */
  name?: string
  items?: { foodId: string; quantity: number; unit: string }[]
}

/**
 * La dispensa non è una quantità memorizzata ma un registro: giacenza = acquisti + correzioni − pasti completati.
 * Così due dispositivi che lavorano insieme non si sovrascrivono (ogni record ha chiave propria).
 */
export interface PantryState {
  purchases: Record<string, PantryPurchase>
  adjustments: Record<string, PantryAdjustment>
  meals: Record<string, MealLog>
}

/**
 * Come vale il piano di un membro: `recurring` = la stessa settimana tipo per tutte le settimane (con una data di fine facoltativa,
 * compresa), `weekly` = un piano per ogni settimana, inserito a mano o copiato da una settimana passata.
 * Sta in un record a parte (non dentro il piano) perché il merge dei piani sceglie la testa per data dell'ultima modifica di un giorno.
 */
export interface PlanSettings extends Versioned {
  memberId: string
  mode: 'recurring' | 'weekly'
  /** AAAA-MM-GG, ultimo giorno compreso in cui il piano ricorrente vale */
  endDate?: string
}

/**
 * Integratore di un membro (vitamine, proteine, magnesio…): quando va preso e, facoltativamente, quante dosi restano.
 * Le scorte non si salvano come numero che cala: `stock` è la quantità contata in `stockAt`, le dosi rimaste si calcolano togliendo
 * le assunzioni registrate dopo (come la dispensa), così due dispositivi non si sovrascrivono.
 */
export type SupplementIcon = 'pill' | 'tablet' | 'powder' | 'drop' | 'liquid'

export interface Supplement extends Versioned {
  id: string
  memberId: string
  name: string
  /** icona scelta dall'utente (capsula, compressa, misurino/polvere, gocce, liquido) */
  icon?: SupplementIcon
  /** testo libero: «1 compressa», «5 g», «2 capsule» */
  dose?: string
  /** orari HH:MM (ordinati); vuoto = una volta al giorno, senza orario */
  times: string[]
  /** giorni della settimana (0 = Lunedì); vuoto = tutti i giorni */
  days: number[]
  /** promemoria (notifica push) agli orari indicati */
  remind: boolean
  /** in pausa: non compare fra le cose da prendere e non manda promemoria */
  paused?: boolean
  /** dosi contate in `stockAt` */
  stock?: number
  stockAt?: string
  /** avviso «sta per finire» sotto questa soglia di dosi */
  lowAt?: number
  notes?: string
  /** AAAA-MM-GG: da quando si prende (per il calcolo di quante volte è stato preso) */
  since: string
}

/** Un'assunzione: `${supplementId}|${AAAA-MM-GG}|${slot}`; slot = indice dell'orario ('0', '1'…) oppure 'x…' per una dose in più. */
export interface SupplementLog extends Versioned {
  key: string
  supplementId: string
  memberId: string
  date: string
  slot: string
  /** ISO: quando è stato preso */
  takenAt: string
  /** false = annullato (resta come record per il merge) */
  taken: boolean
}

/** Pasto salvato / ricetta riutilizzabile della famiglia. */
export interface MealTemplate extends Versioned {
  id: string
  name: string
  items: MealItem[]
}

export interface AppDatabase {
  schema: 'meal-duo-db'
  version: 1
  houseName: string
  members: Member[]
  foodCatalog: FoodCatalogItem[]
  /** la settimana tipo di ogni membro (piano ricorrente) */
  plans: Record<string, WeeklyPlan>
  /** impostazioni di ricorrenza per membro (assenti = ricorrente, senza fine) */
  planSettings: Record<string, PlanSettings>
  /** piani per singola settimana (modalità «una settimana alla volta», oppure eccezioni al piano ricorrente con `override`): chiave `${memberId}|${lunedì AAAA-MM-GG}` */
  weekPlans: Record<string, WeeklyPlan>
  /** pasti salvati / ricette riutilizzabili della famiglia, per id */
  mealTemplates?: Record<string, MealTemplate>
  shopping: ShoppingCheckState
  pantry: PantryState
  /** integratori di tutti i membri, per id */
  supplements: Record<string, Supplement>
  /** registro delle assunzioni, per chiave */
  supplementLogs: Record<string, SupplementLog>
  lastUpdated: string
}

export interface ShoppingFilters {
  excludedMemberIds: string[]
  excludedDays: DayIndex[]
}

export interface ShoppingMemberShare {
  memberId: string
  quantity: number
}

export interface ShoppingLine {
  key: string
  foodId: string
  name: string
  category: FoodCategory
  /** unità base della riga (g, ml, pz o personalizzata) */
  unit: string
  /** quanto serve per i pasti della settimana non ancora completati */
  total: number
  perMember: ShoppingMemberShare[]
  /** quanto ce n'è già in dispensa (stessa unità base della riga) */
  inPantry: number
  /** parte di `inPantry` che serve prima, ai pasti delle settimane precedenti a quella guardata */
  reserved: number
  /** quanto manca: `total` meno ciò che in dispensa è libero */
  toBuy: number
  checked: boolean
  hidden: boolean
}
