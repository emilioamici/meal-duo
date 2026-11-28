/**
 * Novità di ogni versione (la più recente per prima). A ogni deploy compare una volta sola, alla prima apertura dopo l'aggiornamento.
 *
 * REGOLA: ogni PR che si pubblica aumenta di UNO l'ultimo numero (1.0.29 → 1.0.30 …) in package.json e aggiunge qui una voce in cima,
 * in italiano e in inglese, con cosa è cambiato per chi usa l'app (non per chi la sviluppa). Il test `releases.test.ts` controlla che
 * package.json e la prima voce coincidano. Si passa a 2.0.0 solo quando lo decide il proprietario.
 */
export interface ReleaseItem { it: string; en: string }
export interface Release {
  version: string
  /** AAAA-MM-GG */
  date: string
  title: ReleaseItem
  items: ReleaseItem[]
}

export const RELEASES: Release[] = [
  {
    version: '1.0.29',
    date: '2026-11-28',
    title: { it: 'Promemoria dei pasti e novità a ogni aggiornamento', en: 'Meal reminders and news on every update' },
    items: [
      { it: 'Promemoria dei pasti: in Impostazioni → Promemoria pasti scegli a che ora ricevere «è ora di Pranzo», con gli alimenti del tuo piano, anche con l\'app chiusa.', en: 'Meal reminders: in Settings → Meal reminders choose when to get “time for Lunch”, with the foods in your plan, even when the app is closed.' },
      { it: 'Anche a un evento: un\'automazione dell\'app Comandi dell\'iPhone può far partire il promemoria, per esempio alla fine di un allenamento.', en: 'Also on an event: an iPhone Shortcuts automation can trigger the reminder, for example at the end of a workout.' },
      { it: 'Corretto un errore nell\'inserimento degli alimenti: scrivendo «Caffè» non viene più riusato «Caffè e latte di avena»; un nome nuovo resta un alimento nuovo.', en: 'Fixed a bug when adding foods: typing “Coffee” no longer reuses “Coffee and oat milk”; a new name stays a new food.' },
      { it: 'Novità e versione: da ora, dopo ogni aggiornamento, qui trovi cosa è cambiato; il numero di versione è in fondo alle Impostazioni.', en: 'News and version: from now on, after every update you\'ll find what changed here; the version number is at the bottom of Settings.' },
    ],
  },
]
