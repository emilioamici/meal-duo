import type { ReactNode } from 'react'

export type Mascot =
  | 'zenitsu' | 'mochi' | 'pair' | 'zenitsu-peek' | 'mochi-peek'
  | 'mochi-rice' | 'mochi-milk' | 'mochi-chef' | 'mochi-list' | 'mochi-scale' | 'mochi-sleep'
  | 'zenitsu-fish' | 'zenitsu-pizza' | 'zenitsu-cart' | 'zenitsu-calendar' | 'zenitsu-alarm' | 'zenitsu-pantry'
  | 'pair-table' | 'pair-cloud' | 'pair-celebrate' | 'pair-cooking'

/** Le mascotte sono WebP trasparenti (max 480 px) in public/cats, create con Gemini a partire da Zenitsu e Mochi (prompt in docs/mascotte-prompt.md). */
export const mascotSrc = (kind: Mascot) => `${import.meta.env.BASE_URL}cats/${kind}.webp`

export function MascotImg({ kind, className = '' }: { kind: Mascot; className?: string }) {
  return <img src={mascotSrc(kind)} alt="" draggable={false} decoding="async" className={`pointer-events-none select-none ${className}`} />
}

/** Il gattino si affaccia sul bordo superiore di una scheda: sta SOPRA la scheda con le zampe appoggiate al bordo
 * (niente più immagine tagliata dietro il vetro). `pair` = tutti e due, uno per lato. */
export function MascotPeek({ kind, side = 'right', children }: { kind: 'zenitsu' | 'mochi' | 'pair'; side?: 'left' | 'right'; children: ReactNode }) {
  return (
    <div className="relative pt-[50px]">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[52px]">
        {kind === 'pair' ? (
          <>
            <MascotImg kind="zenitsu-peek" className="absolute left-8 top-0 h-full w-auto" />
            <MascotImg kind="mochi-peek" className="absolute right-8 top-0 h-full w-auto" />
          </>
        ) : (
          <MascotImg kind={kind === 'mochi' ? 'mochi-peek' : 'zenitsu-peek'} className={`absolute top-0 h-full w-auto ${side === 'left' ? 'left-8' : 'right-8'}`} />
        )}
      </div>
      <div className="relative">{children}</div>
    </div>
  )
}
