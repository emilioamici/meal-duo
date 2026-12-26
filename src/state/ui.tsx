import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { DayIndex, FoodCategory, ShoppingFilters } from '../types'
import { todayIndex } from '../lib/ids'
import { currentWeekStart } from '../lib/weeks'
import { FOOD_CATEGORIES } from '../lib/foodMatch'

export type Tab = 'today' | 'week' | 'history' | 'shop' | 'settings'

export interface CelebrationEvent { key: number; x: number; y: number; label: string; mascot: 'pair-celebrate' | 'zenitsu-cart' }

interface Ui {
  tab: Tab
  setTab: (t: Tab) => void
  /** la schermata da cui si sono aperte le Impostazioni: ci torna il tasto «Indietro» del telefono */
  settingsFrom: Exclude<Tab, 'settings'>
  /** richiesta di aprire i dettagli della sincronizzazione nelle Impostazioni (dal simbolo in alto, offline o in errore) */
  syncDetails: boolean
  setSyncDetails: (s: boolean) => void
  memberId: string | undefined
  setMemberId: (id: string) => void
  day: DayIndex
  setDay: (d: DayIndex) => void
  /** la settimana guardata (lunedì AAAA-MM-GG): condivisa da Oggi, Settimana, fogli e import; riparte da quella corrente */
  weekStart: string
  setWeekStart: (w: string) => void
  filters: ShoppingFilters
  setFilters: (f: ShoppingFilters) => void
  grouped: boolean
  setGrouped: (g: boolean) => void
  netPantry: boolean
  setNetPantry: (n: boolean) => void
  categoryOrder: FoodCategory[]
  setCategoryOrder: (o: FoodCategory[]) => void
  /** richiesta «Aggiungi alimento» dal menu del PC: la soddisfa la schermata Oggi, che apre il foglio */
  addFood: boolean
  setAddFood: (a: boolean) => void
  toast: string | null
  showToast: (msg: string) => void
  celebration: CelebrationEvent | null
  connectOpen: boolean
  setConnectOpen: (o: boolean) => void
  celebrate: (x: number, y: number, label: string, mascot?: 'pair-celebrate' | 'zenitsu-cart') => void
  /** foglio «Novità»: `new` = quelle dell'aggiornamento, `all` = tutta la cronologia (da Impostazioni) */
  whatsNew: 'new' | 'all' | null
  setWhatsNew: (w: 'new' | 'all' | null) => void
}

const Ctx = createContext<Ui | null>(null)
export const useUi = (): Ui => {
  const c = useContext(Ctx)
  if (!c) throw new Error('UiProvider mancante')
  return c
}

function usePersisted<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try { const r = localStorage.getItem(key); return r ? (JSON.parse(r) as T) : initial } catch { return initial }
  })
  const set = useCallback((n: T) => { setV(n); try { localStorage.setItem(key, JSON.stringify(n)) } catch { /* ignore */ } }, [key])
  return [v, set]
}

export function UiProvider({ children }: { children: ReactNode }) {
  const [tab, setTabState] = useState<Tab>('today')
  const [settingsFrom, setSettingsFrom] = useState<Exclude<Tab, 'settings'>>('today')
  const [syncDetails, setSyncDetails] = useState(false)
  const setTab = useCallback((next: Tab) => { setTabState(next); if (next !== 'settings') setSettingsFrom(next) }, [])
  const [memberId, setMemberId] = usePersisted<string | undefined>('mealduo:member', undefined)
  const [weekStart, setWeekStart] = useState<string>(currentWeekStart())
  const [day, setDay] = useState<DayIndex>(todayIndex())          // focus automatico sul giorno corrente
  const [filters, setFilters] = usePersisted<ShoppingFilters>('mealduo:filters', { excludedMemberIds: [], excludedDays: [] })
  const [grouped, setGrouped] = usePersisted<boolean>('mealduo:grouped', false)
  const [netPantry, setNetPantry] = usePersisted<boolean>('mealduo:netPantry', false)
  const [categoryOrder, setCategoryOrder] = usePersisted<FoodCategory[]>('mealduo:catOrder', [...FOOD_CATEGORIES])
  const [addFood, setAddFood] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [whatsNew, setWhatsNew] = useState<'new' | 'all' | null>(null)
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null)
  // dopo il ritorno dal login con il Worker (redirect) si riapre da solo il flusso di collegamento
  const [connectOpen, setConnectOpen] = useState<boolean>(() => {
    try { const r = sessionStorage.getItem('mealduo:resume-connect') === '1'; sessionStorage.removeItem('mealduo:resume-connect'); return r } catch { return false }
  })

  const showToast = useCallback((msg: string) => setToast(msg), [])
  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(t)
  }, [toast])

  const celebrate = useCallback((x: number, y: number, label: string, mascot: 'pair-celebrate' | 'zenitsu-cart' = 'pair-celebrate') => {
    try { navigator.vibrate?.([18, 40, 24]) } catch { /* iOS: non supportato */ }
    setCelebration({ key: Date.now(), x, y, label, mascot })
  }, [])
  useEffect(() => {
    if (!celebration) return
    const t = window.setTimeout(() => setCelebration(null), 1400)
    return () => window.clearTimeout(t)
  }, [celebration])

  const value = useMemo<Ui>(() => ({ tab, setTab, settingsFrom, syncDetails, setSyncDetails, memberId, setMemberId, day, setDay, weekStart, setWeekStart, filters, setFilters, grouped, setGrouped, netPantry, setNetPantry, categoryOrder, setCategoryOrder, addFood, setAddFood, toast, showToast, celebration, celebrate, connectOpen, setConnectOpen, whatsNew, setWhatsNew }),
    [tab, setTab, settingsFrom, syncDetails, memberId, setMemberId, day, weekStart, filters, setFilters, grouped, setGrouped, netPantry, setNetPantry, categoryOrder, setCategoryOrder, addFood, toast, showToast, celebration, celebrate, connectOpen, whatsNew])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
