import { useState } from 'react'
import { Add, Delete, DeleteSweep, Remove, ShoppingCart, Warning } from './icons'
import { ConfirmButton, EmptyCard, Sheet, TextField } from './ui'
import { FoodInput } from './FoodInput'
import { Fab } from './Chrome'
import { MascotImg } from './Mascots'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { addExtra, emptyPantryStock, ensureFood, foodById, liveFoods, setPantryQuantity, updateFood } from '../services/dbOps'
import { lowPantryItems, pantryList, type PantryEntry } from '../services/pantry'
import { COMMON_UNITS, cleanUnit, formatQuantity, round2, toBase } from '../lib/units'
import { normalizeName } from '../lib/foodMatch'
import { t } from '../i18n'

/** Vista «Dispensa»: giacenze calcolate dal registro (acquisti dalla spesa − pasti completati ± correzioni). */
export function PantryPanel({ fabOpen }: { fabOpen: boolean }) {
  const { db, commit } = useStore()
  const { showToast } = useUi()
  const list = pantryList(db)
  const lowItems = lowPantryItems(db)
  const lowIds = new Set(lowItems.map((x) => x.foodId))
  const [edit, setEdit] = useState<PantryEntry | null>(null)
  const [adding, setAdding] = useState(false)
  return (
    <>
      <div className="mt-3 space-y-2">
        {lowItems.length > 0 && (
          <section className="card card-outlined p-4" data-testid="pantry-low">
            <header className="flex items-center gap-2 text-title-small text-error">
              <Warning size={18} />
              <span>{t('In esaurimento')}</span>
            </header>
            <ul className="mt-2 space-y-1.5">
              {lowItems.map((it) => {
                const missing = round2(Math.max(0, it.minStock - it.current))
                return (
                  <li key={it.foodId} className="box flex items-center justify-between gap-2 !py-2">
                    <span className="min-w-0">
                      <span className="block truncate text-body-medium font-medium">{it.name}</span>
                      <span className="block text-body-small text-on-surface-variant">
                        {t('{cur} rimasti · soglia {min}', { cur: formatQuantity(it.current, it.unit), min: formatQuantity(it.minStock, it.unit) })}
                      </span>
                    </span>
                    <button type="button" className="btn btn-tonal state shrink-0"
                      onClick={() => { commit((d) => addExtra(d, it.name, missing > 0 ? formatQuantity(missing, it.unit) : undefined)); showToast(t('«{name}» aggiunto agli extra della spesa', { name: it.name })) }}>
                      <ShoppingCart size={18} />{t('Aggiungi alla spesa')}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        {list.length === 0 && (
          <EmptyCard mascot={<MascotImg kind="zenitsu-pantry" className="mx-auto h-24 w-auto" />} title={t('Dispensa vuota')}
            text={t('Si riempie quando spunti un articolo nella lista della spesa e si svuota quando completi un pasto.')} />
        )}
        <ul className="space-y-2 md:grid md:grid-cols-2 md:gap-2 md:space-y-0 lg:grid-cols-3">
          {list.map((e) => (
            <li key={`${e.foodId}|${e.unit}`}>
              <button className="card card-filled state flex min-h-[72px] w-full items-center justify-between gap-3 px-4 py-2 text-left" onClick={() => setEdit(e)} aria-label={t('Modifica {name} in dispensa', { name: e.name })}>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{e.name}</span>
                  <span className="block text-body-small text-on-surface-variant">
                    {t(e.category)}
                    {lowIds.has(e.foodId) && <span className="ml-1.5 font-medium text-error">· {t('sta finendo')}</span>}
                  </span>
                </span>
                <span className="shrink-0 font-medium">{formatQuantity(e.quantity, e.unit)}</span>
              </button>
            </li>
          ))}
        </ul>
        {list.length > 0 && (
          <ConfirmButton className="btn btn-danger w-full" title={t('Svuotare la dispensa?')} text={t('Tutte le quantità in dispensa verranno azzerate, per tutta la famiglia. Non si può annullare.')}
            label={<><DeleteSweep size={20} />{t('Svuota dispensa')}</>} onConfirm={() => { commit(emptyPantryStock); showToast(t('Dispensa svuotata')) }} />
        )}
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
  const { db, commit } = useStore()
  const { showToast } = useUi()
  const [seed, setSeed] = useState('')
  const [qty, setQty] = useState('')
  const [minQty, setMinQty] = useState('')
  const key = entry ? `${entry.foodId}|${entry.unit}` : ''
  const food = entry ? foodById(db, entry.foodId) : undefined
  if (entry && seed !== key) {
    setSeed(key)
    setQty(String(entry.quantity))
    setMinQty(food?.minStock ? String(food.minStock) : '')
  }
  if (!entry && seed) setSeed('')
  const n = parseQty(qty)
  const valid = qty.trim() !== '' && Number.isFinite(n) && n >= 0
  const m = parseQty(minQty)
  const minValid = minQty.trim() === '' || (Number.isFinite(m) && m > 0)
  const save = (value: number) => {
    if (!entry) return
    const nextMin = minQty.trim() === '' ? undefined : m
    commit((d) => {
      let next = setPantryQuantity(d, entry.foodId, entry.unit, value)
      if (food && food.minStock !== nextMin) next = updateFood(next, food.id, { minStock: nextMin })
      return next
    })
    showToast(t('Dispensa aggiornata'))
    onClose()
  }
  const step = entry?.unit === 'pz' ? 1 : entry?.unit === 'g' || entry?.unit === 'ml' ? 100 : 1
  return (
    <Sheet open={!!entry} onClose={onClose} title={entry?.name ?? ''}
      action={{ label: t('Salva'), disabled: !valid || !minValid, onClick: () => save(n) }}>
      <p className="text-body-medium text-on-surface-variant">{t('Correggi la quantità presente in casa (in {unit}).', { unit: entry?.unit ?? '' })}</p>
      <div className="mt-4 flex items-center gap-2">
        <button className="icon-btn icon-btn-tonal state" aria-label={t('Meno')} onClick={() => setQty(String(Math.max(0, round2((valid ? n : 0) - step))))}><Remove size={20} /></button>
        <TextField label={t('Quantità')} className="flex-1" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} aria-label={t('Quantità')} />
        <button className="icon-btn icon-btn-tonal state" aria-label={t('Più')} onClick={() => setQty(String(round2((valid ? n : 0) + step)))}><Add size={20} /></button>
      </div>
      {food && (
        <TextField label={t('Avvisa sotto ({unit})', { unit: food.unit })} className="mt-4" inputMode="decimal" value={minQty} placeholder={t('facoltativo')} onChange={(e) => setMinQty(e.target.value)} />
      )}
      <ConfirmButton className="btn btn-danger mt-4 w-full" title={t('Svuotare la giacenza?')} text={t('La quantità in dispensa verrà azzerata.')} label={<><Delete size={20} />{t('Svuota')}</>} onConfirm={() => save(0)} />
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
      action={{ label: t('Aggiungi'), disabled: !valid, onClick: save }}>
      <FoodInput value={name} catalog={liveFoods(db)} autoFocus onChange={(x) => { setName(x); setFoodId(undefined) }} onPick={(f) => { setName(f.name); setFoodId(f.id); setUnit(f.unit) }} />
      <div className="grid grid-cols-2 gap-3">
        <div><TextField label={t('Quantità')} className="mt-4" inputMode="decimal" value={qty} placeholder="500" onChange={(e) => setQty(e.target.value)} aria-label={t('Quantità')} /></div>
        <div><TextField label={t('Unità')} className="mt-4" list="pantryunits" value={unit} onChange={(e) => setUnit(e.target.value)} aria-label={t('Unità di misura')} /><datalist id="pantryunits">{COMMON_UNITS.map((u) => <option key={u} value={u} />)}</datalist></div>
      </div>
    </Sheet>
  )
}
