/** Entro questi ms dall'apertura, se non si è ancora toccato nulla, l'aggiornamento si applica subito. */
export const STARTUP_WINDOW = 10_000

/** Momento in cui ricaricare non disturba: app in background, oppure appena aperta e non ancora toccata. */
export const isSafeMoment = ({ hidden, touched, sinceOpen }: { hidden: boolean; touched: boolean; sinceOpen: number }): boolean =>
  hidden || (!touched && sinceOpen < STARTUP_WINDOW)
