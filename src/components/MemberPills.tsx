import type { Member } from '../types'
import { Avatar, Chip } from './ui'
import { t } from '../i18n'

export function MemberPills({ members, value, onChange }: { members: Member[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label={t('Membro della famiglia')}>
      {members.map((m) => (
        <Chip key={m.id} role="tab" aria-selected={value === m.id} onClick={() => onChange(m.id)} selected={value === m.id} leading={<Avatar member={m} size={24} />}>{m.name}
        </Chip>
      ))}
    </div>
  )
}
