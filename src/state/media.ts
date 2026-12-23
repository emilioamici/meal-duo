import { useEffect, useState } from 'react'

/** Vero finché la media query corrisponde (si aggiorna ruotando il telefono o ridimensionando la finestra). */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const update = () => setOn(m.matches)
    update()
    m.addEventListener('change', update)
    return () => m.removeEventListener('change', update)
  }, [query])
  return on
}

/** Classi di finestra di Material 3 (le stesse di tailwind.config.js). */
export const MEDIUM = '(min-width: 600px)'
export const EXPANDED = '(min-width: 840px)'
export const LARGE = '(min-width: 1200px)'
