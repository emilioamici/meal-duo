import { useState } from 'react'
import { Add, Delete, Remove } from './icons'
import { ConfirmButton, EmptyCard, Sheet, TextField } from './ui'
import { FoodInput } from './FoodInput'
import { Fab } from './Chrome'
import { MascotImg } from './Mascots'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { ensureFood, foodById, liveFoods, setPantryQuantity } from '../services/dbOps'
import { pantryList, type PantryEntry } from '../services/pantry'
import { COMMON_UNITS, cleanUnit, formatQuantity, round2, toBase } from '../lib/units'
import { normalizeName } from '../lib/foodMatch'
import { t } from '../i18n'

/** Vista «Dispensa»: giacenze calcolate dal registro (acquisti dalla spesa − pasti completati ± correzioni). */
export function PantryPanel({ fabOpen }: { fabOpen: boolean }) {
  const { db } = useStore()
  const list = pantryList(db)
  const [edit, setEdit] = useState<PantryEntry | null>(null)
  const [adding, setAdding] = useState(false)
  return (
    <>
      <div className="mt-3 space-y-2">
        {list.length === 0 && (
          <EmptyCard mascot={<MascotImg kind="zenitsu-pantry" className="mx-auto h-24 w-auto" />} title={t('Dispensa vuota')}
            text={t('Si riempie quando spunti un articolo nella lista della spesa e si svuota quando completi un pasto.')} />
        )}
        <ul className="space-y-2 md:grid md:grid-cols-2 md:gap-2 md:space-y-0 lg:grid-cols-3">
          {list.map((e) => (
            <li key={`${e.foodId}|${e.unit}`}>
              <button className="card card-elevated state flex min-h-[72px] w-full items-center justify-between gap-3 px-4 py-2 text-left" onClick={() => setEdit(e)} aria-label={t('Modifica {name} in dispensa', { name: e.name })}>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{e.name}</span>
                  <span className="block text-body-small text-on-surface-variant">{t(e.category)}</span>
                </span>
                <span className="shrink-0 font-medium">{formatQuantity(e.quantity, e.unit)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {fabOpen && <Fab label={t('Aggiungi alla dispensa')} onClick={() => setAdding(true)} />}
      <EditSheet entry={edit} onClose={() => setEdit(null)} />
      <AddSheet open={adding} onClose={() => setAdding(false)} />
    </>
  )
}

function parseQty(s: string): number {
  return Number(s.replace(',', '.'))
}

function EditSheet({ entry, onClose }: { entry: PantryEntry | null; onClose: () => void }) {
  const { commit } = useStore()
  const { showToast } = useUi()
  const [seed, setSeed] = useState('')
  const [qty, setQty] = useState('')
  const key = entry ? `${entry.foodId}|${entry.unit}` : ''
  if (entry && seed !== key) { setSeed(key); setQty(String(entry.quantity)) }
  if (!entry && seed) setSeed('')
  const n = parseQty(qty)
  const valid = qty.trim() !== '' && Number.isFinite(n) && n >= 0
  const save = (value: number) => {
    if (!entry) return
    commit((d) => setPantryQuantity(d, entry.foodId, entry.unit, value))
    showToast(t('Dispensa aggiornata'))
    onClose()
  }
  const step = entry?.unit === 'pz' ? 1 : entry?.unit === 'g' || entry?.unit === 'ml' ? 100 : 1
  return (
    <Sheet open={!!entry} onClose={onClose} title={entry?.name ?? ''}
      footer={<button className="sheet-action state" disabled={!valid} onClick={() => save(n)}>{t('Salva')}</button>}>
      <p className="text-body-medium text-on-surface-variant">{t('Correggi la quantità presente in casa (in {unit}).', { unit: entry?.unit ?? '' })}</p>
      <div className="mt-4 flex items-center gap-2">
        <button className="icon-btn icon-btn-tonal state" aria-label={t('Meno')} onClick={() => setQty(String(Math.max(0, round2((valid ? n : 0) - step))))}><Remove size={20} /></button>
        <TextField label={t('Quantità')} className="flex-1" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} aria-label={t('Quantità')} />
        <button className="icon-btn icon-btn-tonal state" aria-label={t('Più')} onClick={() => setQty(String(round2((valid ? n : 0) + step)))}><Add size={20} /></button>
      </div>
      <ConfirmButton className="btn btn-outlined btn-danger mt-4 w-full" title={t('Svuotare la giacenza?')} text={t('La quantità in dispensa verrà azzerata.')} label={<><Delete size={20} />{t('Svuota')}</>} onConfirm={() => save(0)} />
    </Sheet>
  )
}

function AddSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, commit } = useStore()
  const { showToast } = useUi()
  const [name, setName] = useState('')
  const [foodId, setFoodId] = useState<string | undefined>()
  const [qty, setQty] = useState('')
  const [unit, setUnit] = useState('g')
  const n = parseQty(qty)
  const valid = name.trim() !== '' && qty.trim() !== '' && Number.isFinite(n) && n > 0
  const save = () => {
    if (!valid) return
    const base = toBase(n, cleanUnit(unit))
    const picked = foodId ? foodById(db, foodId) : undefined
    commit((d) => {
      const r = picked && normalizeName(picked.name) === normalizeName(name) ? { db: d, food: picked } : ensureFood(d, name, cleanUnit(unit), undefined, { exact: true })
      const cur = pantryList(r.db).find((e) => e.foodId === r.food.id && e.unit === base.unit)?.quantity ?? 0
      return setPantryQuantity(r.db, r.food.id, base.unit, cur + base.quantity)
    })
    showToast(t('Aggiunto alla dispensa'))
    setName(''); setFoodId(undefined); setQty(''); onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title={t('Aggiungi alla dispensa')}
      footer={<button className="sheet-action state" disabled={!valid} onClick={save}><Add size={20} />{t('Aggiungi')}</button>}>
      <FoodInput value={name} catalog={liveFoods(db)} autoFocus onChange={(x) => { setName(x); setFoodId(undefined) }} onPick={(f) => { setName(f.name); setFoodId(f.id); setUnit(f.unit) }} />
      <div className="grid grid-cols-2 gap-3">
        <div><TextField label={t('Quantità')} className="mt-4" inputMode="decimal" value={qty} placeholder="500" onChange={(e) => setQty(e.target.value)} aria-label={t('Quantità')} /></div>
        <div><TextField label={t('Unità')} className="mt-4" list="pantryunits" value={unit} onChange={(e) => setUnit(e.target.value)} aria-label={t('Unità di misura')} /><datalist id="pantryunits">{COMMON_UNITS.map((u) => <option key={u} value={u} />)}</datalist></div>
      </div>
    </Sheet>
  )
}
