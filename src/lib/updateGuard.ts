import { useEffect } from 'react'

/**
 * Semaforo per l'aggiornamento automatico (come in Clean Duo): l'app non si ricarica da sola finché si perderebbe qualcosa,
 * cioè con un foglio aperto, una bozza di testo, la scelta di un file in corso o un'operazione segnalata con `useUpdateBusy`.
 */
let busyCount = 0

/** Segna l'app come occupata finché `active` è vero (es. accesso con Google in corso, modifiche non ancora salvate). */
export function useUpdateBusy(active: boolean): void {
  useEffect(() => {
    if (!active) return
    busyCount++
    return () => { busyCount-- }
  }, [active])
}

/** Campi in cui si è scritto: contano come bozza finché restano a schermo e non sono vuoti, anche senza il focus. */
const edited = new Set<HTMLInputElement | HTMLTextAreaElement>()
const NOT_TEXT = ['checkbox', 'radio', 'file', 'range', 'button', 'submit']

function hasDraft(): boolean {
  for (const el of edited) {
    if (!el.isConnected) edited.delete(el)
    else if (el.value.trim() !== '') return true
  }
  return false
}

/** Selettore di file aperto: su Android copre l'app, che risulta «in background» mentre si sceglie. */
let pickingFile = false
const isFileInput = (x: EventTarget | null) => x instanceof HTMLInputElement && x.type === 'file'

if (typeof document !== 'undefined') {
  document.addEventListener('input', (e) => {
    const el = e.target
    if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NOT_TEXT.includes(el.type))) edited.add(el)
  }, true)
  document.addEventListener('click', (e) => { if (isFileInput(e.target)) pickingFile = true }, true)
  document.addEventListener('cancel', (e) => { if (isFileInput(e.target)) pickingFile = false }, true)
  document.addEventListener('pointerdown', () => { pickingFile = false }, true) // si tocca di nuovo l'app: file scelto e letto
}

/** L'app può ricaricarsi adesso senza far perdere nulla? */
export const canReloadNow = (): boolean => busyCount === 0 && !pickingFile && !hasDraft() && !document.querySelector('[role="dialog"], [role="alertdialog"]')
