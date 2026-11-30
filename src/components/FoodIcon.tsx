import type { ComponentType } from 'react'
import { Cookie, Croissant, Salad, Soup, UtensilsCrossed, Banana } from 'lucide-react'
import { normalizeName } from '../lib/foodMatch'

type Icon = ComponentType<{ size?: number; strokeWidth?: number; className?: string }>
/** Icona di un pasto in base al nome (colazione → cornetto, pranzo → insalata, cena → zuppa…). */
export function mealIcon(name: string): Icon {
  const n = normalizeName(name)
  if (/colazion|breakfast/.test(n)) return Croissant
  if (/pranzo|lunch/.test(n)) return Salad
  if (/cena|dinner|supper/.test(n)) return Soup
  if (/merenda|snack|spuntino/.test(n)) return Cookie
  if (/workout|palestra|allenament/.test(n)) return Banana
  return UtensilsCrossed
}

export function MealIcon({ name, size = 16, className = '' }: { name: string; size?: number; className?: string }) {
  const I = mealIcon(name)
  return <I size={size} className={className} aria-hidden />
}
