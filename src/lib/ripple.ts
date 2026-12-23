/**
 * Ripple di Material 3 su ogni elemento con la classe `.state`: un cerchio del colore del contenuto che si apre dal punto toccato.
 * Un solo ascoltatore per tutta l'app; il disegno è in `.state::after` (index.css). Con «Riduci movimento» resta solo il velo di stato.
 */
export function startRipple(): void {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)')
  document.addEventListener('pointerdown', (e) => {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>('.state')
    if (!el || still.matches || (el as HTMLButtonElement).disabled) return
    const r = el.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    const far = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y))
    el.style.setProperty('--ripple-x', `${x}px`)
    el.style.setProperty('--ripple-y', `${y}px`)
    try {
      el.animate({ '--ripple-r': ['0px', `${Math.ceil(far * 1.45)}px`], '--ripple-o': [0.12, 0.12, 0] } as PropertyIndexedKeyframes, { duration: 450, easing: 'cubic-bezier(0.2, 0, 0, 1)' })
    } catch { /* browser senza proprietà registrate: resta il velo di pressione */ }
  }, { passive: true })
}
