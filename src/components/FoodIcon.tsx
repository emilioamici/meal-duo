import type { ComponentType } from 'react'
import { BakeryDining, Cookie, Leaf, Nutrition, Restaurant, SoupKitchen } from './icons'
import { normalizeName } from '../lib/foodMatch'

type Icon = ComponentType<{ size?: number; strokeWidth?: number; className?: string }>
/** Icona di un pasto in base al nome (colazione → cornetto, pranzo → insalata, cena → zuppa…). */
export function mealIcon(name: string): Icon {
  const n = normalizeName(name)
  if (/colazion|breakfast/.test(n)) return BakeryDining
  if (/pranzo|lunch/.test(n)) return Leaf
  if (/cena|dinner|supper/.test(n)) return SoupKitchen
  if (/merenda|snack|spuntino/.test(n)) return Cookie
  if (/workout|palestra|allenament/.test(n)) return Nutrition
  return Restaurant
}

export function MealIcon({ name, size = 16, className = '' }: { name: string; size?: number; className?: string }) {
  const I = mealIcon(name)
  return <I size={size} className={className} aria-hidden />
}
