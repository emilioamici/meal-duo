import { useEffect, useState } from 'react'
import { Check } from './icons'
import { Sheet, onColor } from './ui'
import { useStore } from '../state/store'
import { MEMBER_COLORS, updateMember } from '../services/dbOps'
import type { Member } from '../types'
import { t } from '../i18n'

/** Colore del membro (compare nei badge della spesa): il resto si modifica direttamente nella scheda Famiglia. */
export function MemberSheet({ open, member, onClose }: { open: boolean; member?: Member; onClose: () => void }) {
  const { commit } = useStore()
  const [color, setColor] = useState(MEMBER_COLORS[0])
  useEffect(() => { if (open && member) setColor(member.color) }, [open, member?.id, member?.color]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet open={open} onClose={onClose} title={t('Colore di {name}', { name: member?.name ?? '' })}
      footer={<button className="sheet-action state" onClick={() => { if (member) commit((d) => updateMember(d, member.id, { color })); onClose() }}>{t('Salva')}</button>}>
      <div className="flex flex-wrap gap-3 px-1 pt-2">
        {MEMBER_COLORS.map((c) => (
          <button key={c} type="button" aria-label={t('Colore {c}', { c })} aria-pressed={color === c} onClick={() => setColor(c)}
            className="state flex h-12 w-12 items-center justify-center rounded-full" style={{ background: c, color: onColor(c) }}>
            {color === c && <Check size={24} />}
          </button>
        ))}
      </div>
    </Sheet>
  )
}
