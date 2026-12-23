import { createContext, useContext } from 'react'

/**
 * Nodi di montaggio fuori dal contenitore animato delle pagine: `overlay` per il FAB, `appbar` per la top app bar della schermata.
 * Sono nello stato di Shell (ref callback) così i consumatori si ri-renderizzano appena il nodo esiste.
 * Fogli e dialog non li usano: vanno in un portal su document.body, come in MoneyDuo.
 */
export interface OverlayHosts { overlay: HTMLElement | null; appbar: HTMLElement | null }
export const OverlayCtx = createContext<OverlayHosts>({ overlay: null, appbar: null })
export const useOverlay = (): OverlayHosts => useContext(OverlayCtx)
