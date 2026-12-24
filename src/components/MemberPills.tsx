import type { Member } from '../types'
import { Check } from './icons'
import { t } from '../i18n'

/** Di chi si guarda il piano: selettore a segmenti a tutta larghezza, come «Tutti / Condivisi / persone» di Money Duo; oltre 4 persone scorre. */
export function MemberPills({ members, value, onChange }: { members: Member[]; value: string; onChange: (id: string) => void }) {
  const many = members.length > 4
  return (
    <div className={`flex w-full ${many ? 'overflow-x-auto' : ''}`} role="tablist" aria-label={t('Membro della famiglia')}>
      {members.map((m) => (
        <button key={m.id} type="button" role="tab" aria-selected={value === m.id} data-on={value === m.id} onClick={() => onChange(m.id)} className={`group-btn state ${many ? '!flex-none' : ''}`}>
          {value === m.id && <Check size={18} />}<span className="truncate">{m.name}</span>
        </button>
      ))}
    </div>
  )
}
