import { useMemo, useState } from 'react'
import { Add } from './icons'
import { TextField } from './ui'
import type { FoodCatalogItem } from '../types'
import { normalizeName, searchFoods } from '../lib/foodMatch'
import { tb } from '../i18n/rich'
import { t } from '../i18n'

/**
 * Campo nome alimento con autocompletamento immediato sul catalogo condiviso
 * (case-insensitive, accenti, plurali e typo lievi). Selezionare un suggerimento condivide foodId e unità.
 */
export function FoodInput({ value, onChange, catalog, onPick, autoFocus }: {
  value: string
  onChange: (text: string) => void
  catalog: FoodCatalogItem[]
  onPick: (food: FoodCatalogItem) => void
  autoFocus?: boolean
}) {
  const [focused, setFocused] = useState(false)
  const suggestions = useMemo(() => searchFoods(catalog, value, 4), [catalog, value])
  const exact = suggestions.some((f) => normalizeName(f.name) === normalizeName(value))
  const showList = focused && value.trim().length > 0 && (suggestions.length > 0 || !exact)

  return (
    <div className="relative">
      <TextField
        label={t('Alimento')} value={value} autoFocus={autoFocus} placeholder={t('es. Petto di pollo')} autoComplete="off" autoCapitalize="sentences"
        onChange={(e) => onChange(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => window.setTimeout(() => setFocused(false), 120)}
        aria-autocomplete="list" aria-label={t('Nome alimento')}
      />
      {showList && (
        <ul className="mt-1 overflow-hidden rounded-xs bg-surface-container py-2 shadow-2" role="listbox">
          {suggestions.map((f) => (
            <li key={f.id}>
              <button type="button" role="option" aria-selected={false}
                className="state flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-2 text-left text-body-large"
                onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(f); setFocused(false) }}>
                <span>{f.name}</span>
                <span className="shrink-0 text-body-small text-on-surface-variant">{f.unit} · {t(f.category)}</span>
              </button>
            </li>
          ))}
          {!exact && (
            <li className="flex items-center gap-2 border-t border-outline-variant px-4 py-3 text-body-small text-on-surface-variant">
              <Add size={20} className="text-primary" />
              <span>{tb('Nuovo alimento «<b>{name}</b>»: verrà aggiunto al catalogo condiviso', { name: value.trim() })}</span>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
