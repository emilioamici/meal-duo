import { useEffect, useRef, useState } from 'react'
import { Delete } from './icons'
import { t } from '../i18n'

const ACTION_W = 72

/**
 * Riga con azione nascosta, come nelle Transazioni di Money Duo: scorrendola verso sinistra compare «Elimina».
 * Il trascinamento non parte dal campo della quantità. Con il mouse il cestino compare al passaggio e con il focus.
 */
export function ListRow({ children, label, onDelete }: { children: React.ReactNode; label: string; onDelete: () => void }) {
  const [offset, setOffset] = useState(0)
  const [drag, setDrag] = useState(false)
  const g = useRef({ id: -1, sx: 0, sy: 0, base: 0, mode: '' as '' | 'h' | 'v' })
  const root = useRef<HTMLDivElement>(null)
  const opened = offset < 0
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (opened || drag) { setShow(true); return }
    const id = setTimeout(() => setShow(false), 250)
    return () => clearTimeout(id)
  }, [opened, drag])
  useEffect(() => {
    if (!opened) return
    const away = (e: PointerEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOffset(0) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [opened])

  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('input') || (e.pointerType === 'mouse' && e.button !== 0)) return
    g.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, base: offset, mode: '' }
  }
  const move = (e: React.PointerEvent) => {
    const s = g.current
    if (e.pointerId !== s.id || s.mode === 'v') return
    const dx = e.clientX - s.sx, dy = e.clientY - s.sy
    if (!s.mode) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      s.mode = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'h' : 'v'
      if (s.mode === 'h') { e.currentTarget.setPointerCapture(e.pointerId); setDrag(true) }
      return
    }
    setOffset(Math.max(-ACTION_W, Math.min(0, s.base + dx)))
  }
  const up = (e: React.PointerEvent) => {
    const s = g.current
    if (e.pointerId !== s.id) return
    if (s.mode === 'h') { setDrag(false); setOffset((o) => (o < -ACTION_W / 2 ? -ACTION_W : 0)) }
    s.id = -1
  }

  return (
    <div ref={root} className="group relative overflow-hidden">
      {show && (
        <div className="absolute inset-y-0 right-0 flex" style={{ width: ACTION_W }}>
          <button className="flex w-full flex-col items-center justify-center gap-1 state bg-error text-label-small text-on-error" aria-label={label} onClick={() => { setOffset(0); onDelete() }}>
            <Delete size={20} />{t('Elimina')}
          </button>
        </div>
      )}
      <div className={`relative touch-pan-y state ${show ? 'bg-surface-container-low' : ''}`} data-dragged={drag || undefined} style={{ transform: `translateX(${offset}px)`, transition: drag ? 'none' : 'transform var(--md-sys-motion-spatial-fast)' }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {children}
        <button type="button" aria-label={label} onClick={onDelete}
          className="state !absolute right-1 top-1 hidden h-7 w-7 items-center justify-center rounded-full bg-error-container text-on-error-container opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:flex">
          <Delete size={18} />
        </button>
      </div>
    </div>
  )
}
