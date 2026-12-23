import type { Transition } from 'framer-motion'

/** Molle di M3 Expressive (rigidità e smorzamento ufficiali; smorzamento = 2 · ζ · √rigidità). «Spatial» muove, «effects» cambia colore e opacità. */
const spring = (stiffness: number, ratio: number): Transition => ({ type: 'spring', stiffness, damping: 2 * ratio * Math.sqrt(stiffness) })
export const SPATIAL_FAST = spring(800, 0.6)
export const SPATIAL = spring(380, 0.8)
export const EFFECTS = spring(1600, 1)

type Curve = [number, number, number, number]
/** Curve per le transizioni: entrata, uscita ed espansioni. */
export const EMPHASIZED: Curve = [0.2, 0, 0, 1]
export const DECELERATE: Curve = [0.05, 0.7, 0.1, 1]
export const ACCELERATE: Curve = [0.3, 0, 0.8, 0.15]
