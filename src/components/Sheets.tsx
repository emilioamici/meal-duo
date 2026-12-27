import { useEffect, useState } from 'react'
import { BookmarkAdd, ContentCopy, Delete } from './icons'
import type { DayIndex, MealItem } from '../types'
import { DAY_INDEXES } from '../types'
import { Chip, ConfirmButton, Sheet, TextField } from './ui'
import { FoodInput } from './FoodInput'
import { MemberPills } from './MemberPills'
import { useStore } from '../state/store'
import { variantQuantities } from '../services/variants'
import { dayPlan } from '../services/planning'
import {
  addMeal, addMealFromTemplate, applyMealTemplate, copyDay, copyMeal, deleteMealTemplate, ensureFood, foodById,
  liveFoods, liveMealTemplates, removeItem, removeMeal, renameMeal, saveMealTemplate, upsertItem,
} from '../services/dbOps'
import { COMMON_UNITS, cleanUnit, formatQuantity, round2 } from '../lib/units'
import { normalizeName } from '../lib/foodMatch'
import { uid } from '../lib/ids'
import { useUi } from '../state/ui'
import { tb } from '../i18n/rich'
import { t, dayLong, dayShort, tp } from '../i18n'

/* ---------------- Aggiungi / modifica alimento in un pasto ---------------- */
export function ItemSheet({ open, onClose, memberId, day, mealId, item }: {
  open: boolean; onClose: () => void; memberId: string; day: DayIndex; mealId?: string; item?: MealItem
}) {
  const { db, commit } = useStore()
  const { showToast, weekStart } = useUi()
  const meals = dayPlan(db, memberId, weekStart, day)?.meals ?? []
  const [name, setName] = useState('')
  const [foodId, setFoodId] = useState<string | undefined>()
  const [qty, setQty] = useState('')
  const [unit, setUnit] = useState('g')
  const [targetMeal, setTargetMeal] = useState<string | undefined>(mealId)

  useEffect(() => {
    if (!open) return
    const f = item ? foodById(db, item.foodId) : undefined
    setName(f?.name ?? '')
    setFoodId(item?.foodId)
    setQty(item ? String(item.quantity) : '')
    setUnit(item?.unit ?? 'g')
    setTargetMeal(mealId ?? meals[0]?.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id, mealId])
  useEffect(() => {
    if (open && !targetMeal && meals[0]?.id) setTargetMeal(meals[0].id)
  }, [open, targetMeal, meals])

  const qn = Number(qty.replace(',', '.'))
  const valid = name.trim().length > 0 && qty.trim() !== '' && Number.isFinite(qn) && qn > 0 && !!targetMeal

  const variantOptions = foodId && qn > 0 ? variantQuantities(db, foodId, qn, unit) : []

  const save = () => {
    if (!valid || !targetMeal) return
    const u = cleanUnit(unit)
    const picked = foodId ? foodById(db, foodId) : undefined
    const reuse = picked && normalizeName(picked.name) === normalizeName(name)
    commit((d) => {
      const r = reuse ? { db: d, food: picked } : ensureFood(d, name, u, undefined, { exact: true })
      return upsertItem(r.db, memberId, day, targetMeal, { id: item?.id ?? uid('it'), foodId: r.food.id, quantity: qn, unit: u }, weekStart)
    })
    showToast(item ? t('Alimento aggiornato') : t('Alimento aggiunto'))
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={item ? t('Modifica alimento') : t('Aggiungi alimento')}
      action={{ label: item ? t('Salva') : t('Aggiungi'), disabled: !valid, onClick: save }}>
      <FoodInput value={name} catalog={liveFoods(db)} autoFocus={!item}
        onChange={(t) => { setName(t); setFoodId(undefined) }}
        onPick={(f) => { setName(f.name); setFoodId(f.id); setUnit(f.unit) }} />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <TextField label={t('Quantità')} className="mt-4" inputMode="decimal" value={qty} placeholder="150" onChange={(e) => setQty(e.target.value)} aria-label={t('Quantità')} />
        </div>
        <div>
          <TextField label={t('Unità')} className="mt-4" list="units" value={unit} onChange={(e) => setUnit(e.target.value)} aria-label={t('Unità di misura')} />
          <datalist id="units">{COMMON_UNITS.map((u) => <option key={u} value={u} />)}</datalist>
        </div>
      </div>
      <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
        {['g', 'ml', 'pz'].map((u) => (
          <Chip key={u} selected={cleanUnit(unit) === u} onClick={() => setUnit(u)}>{u}</Chip>
        ))}
      </div>

      {variantOptions.length > 0 && (
        <>
          <label className="label">{t('Sostituisci con una variante')}</label>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {variantOptions.map(({ option, quantity }) => (
              <Chip key={option.food.id} onClick={() => { setName(option.food.name); setFoodId(option.food.id); setQty(String(round2(quantity))); setUnit(option.unit) }}>
                {option.food.name} · {formatQuantity(quantity, option.unit)}
              </Chip>
            ))}
          </div>
        </>
      )}

      <label className="label">{t('Pasto')}</label>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {meals.map((m) => (
          <Chip key={m.id} selected={targetMeal === m.id} onClick={() => setTargetMeal(m.id)}>{m.name}</Chip>
        ))}
        {meals.length === 0 && <p className="text-body-medium text-on-surface-variant">{t('Nessun pasto: aggiungine uno dalla schermata Oggi.')}</p>}
      </div>
      {item && (
        <ConfirmButton className="btn btn-danger mt-4" title={t('Eliminare l\'alimento?')} text={t('Verrà tolto da questo pasto.')} label={<><Delete size={20} />{t('Elimina alimento')}</>}
          onConfirm={() => { commit((d) => removeItem(d, memberId, day, item.id, weekStart)); onClose() }} />
      )}
    </Sheet>
  )
}

/* ---------------- Nuovo pasto / rinomina / elimina / template ---------------- */
export function MealSheet({ open, onClose, memberId, day, meal }: {
  open: boolean; onClose: () => void; memberId: string; day: DayIndex; meal?: { id: string; name: string }
}) {
  const { db, commit } = useStore()
  const { weekStart, showToast } = useUi()
  const [name, setName] = useState('')
  const [scale, setScale] = useState(1)
  const [copyOpen, setCopyOpen] = useState(false)
  useEffect(() => {
    if (open) {
      setName(meal?.name ?? '')
      setScale(1)
      setCopyOpen(false)
    }
  }, [open, meal?.id, meal?.name])

  const liveMeal = meal ? dayPlan(db, memberId, weekStart, day)?.meals.find((m) => m.id === meal.id) : undefined
  const templates = liveMealTemplates(db)

  const save = () => {
    if (!name.trim()) return
    commit((d) => (meal ? renameMeal(d, memberId, day, meal.id, name, weekStart) : addMeal(d, memberId, day, name, weekStart)))
    onClose()
  }
  const saveAsTemplate = () => {
    if (!liveMeal || liveMeal.items.length === 0) return
    const tplName = name.trim() || liveMeal.name
    commit((d) => saveMealTemplate(d, tplName, liveMeal.items))
    showToast(t('Pasto «{name}» salvato tra i modelli', { name: tplName }))
  }
  const useTemplate = (tplId: string) => {
    commit((d) => (meal
      ? applyMealTemplate(d, memberId, day, meal.id, tplId, scale, weekStart)
      : addMealFromTemplate(d, memberId, day, tplId, scale, weekStart, name.trim() || undefined)))
    showToast(t('Pasto salvato applicato'))
    onClose()
  }

  return (
    <>
      <Sheet open={open} onClose={onClose} title={meal ? t('Modifica pasto') : t('Nuovo pasto')}
        action={{ label: meal ? t('Salva') : t('Aggiungi'), name: meal ? undefined : t('Aggiungi pasto'), disabled: !name.trim(), onClick: save }}>
        <TextField label={t('Nome')} className="mt-2" value={name} autoFocus placeholder={t('es. Spuntino serale')} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
        {!meal && (
          <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
            {['Spuntino serale', 'Pre-workout', 'Post-workout'].map((s) => <Chip key={s} onClick={() => setName(t(s))}>{t(s)}</Chip>)}
          </div>
        )}

        {templates.length > 0 && (
          <div className="mt-4">
            <div className="flex items-center justify-between gap-2">
              <label className="label !mt-0">{meal ? t('Aggiungi da pasto salvato') : t('Da un pasto salvato')}</label>
              <div className="flex gap-1">
                {[1, 1.5, 2].map((k) => (
                  <Chip key={k} selected={scale === k} onClick={() => setScale(k)}>×{k}</Chip>
                ))}
              </div>
            </div>
            <ul className="mt-2 space-y-1.5">
              {templates.map((tpl) => (
                <li key={tpl.id} className="box flex items-center gap-2 !py-2">
                  <button type="button" className="state min-w-0 flex-1 rounded-sm px-2 py-1 text-left" onClick={() => useTemplate(tpl.id)}>
                    <span className="block truncate text-body-medium font-medium">{tpl.name}</span>
                    <span className="block truncate text-body-small text-on-surface-variant">{tp(tpl.items.length, '{n} alimento', '{n} alimenti', { n: tpl.items.length })}</span>
                  </button>
                  <button type="button" className="icon-btn state" aria-label={t('Elimina modello {name}', { name: tpl.name })}
                    onClick={() => commit((d) => deleteMealTemplate(d, tpl.id))}>
                    <Delete size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {meal && liveMeal && liveMeal.items.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn btn-tonal state flex-1" onClick={saveAsTemplate}>
              <BookmarkAdd size={20} />{t('Salva come modello')}
            </button>
            <button type="button" className="btn btn-tonal state flex-1" onClick={() => setCopyOpen(true)}>
              <ContentCopy size={20} />{t('Copia pasto')}
            </button>
          </div>
        )}

        {meal && (
          <ConfirmButton className="btn btn-danger mt-4" title={t('Eliminare il pasto?')} text={t('Verranno eliminati anche i suoi alimenti.')} label={<><Delete size={20} />{t('Elimina pasto')}</>}
            onConfirm={() => { commit((d) => removeMeal(d, memberId, day, meal.id, weekStart)); onClose() }} />
        )}
      </Sheet>
      {meal && <CopyMealSheet open={copyOpen} onClose={() => setCopyOpen(false)} memberId={memberId} from={day} meal={meal} />}
    </>
  )
}

/* ---------------- Copia un giorno su altri giorni / membri ---------------- */
export function CopyDaySheet({ open, onClose, memberId, from }: { open: boolean; onClose: () => void; memberId: string; from: DayIndex }) {
  const { members, commit } = useStore()
  const { showToast, weekStart } = useUi()
  const [targets, setTargets] = useState<DayIndex[]>([])
  const [toMemberId, setToMemberId] = useState(memberId)
  useEffect(() => {
    if (open) { setTargets([]); setToMemberId(memberId) }
  }, [open, from, memberId])
  const sameMember = toMemberId === memberId
  const selectableDays = DAY_INDEXES.filter((d) => !sameMember || d !== from)
  const toggle = (d: DayIndex) => setTargets((t) => (t.includes(d) ? t.filter((x) => x !== d) : [...t, d]))
  const onChangeMember = (id: string) => {
    setToMemberId(id)
    if (id === memberId) setTargets((prev) => prev.filter((d) => d !== from))
  }
  return (
    <Sheet open={open} onClose={onClose} title={t('Copia {day}', { day: dayLong(from) })}
      footer={<button className="sheet-action state" disabled={targets.length === 0}
        onClick={() => { commit((d) => copyDay(d, memberId, from, targets, weekStart, toMemberId)); showToast(tp(targets.length, 'Copiato su {n} giorno', 'Copiato su {n} giorni', { n: targets.length })); onClose() }}>
        {targets.length ? tp(targets.length, 'Copia su {n} giorno', 'Copia su {n} giorni', { n: targets.length }) : t('Copia su …')}
      </button>}>
      <p className="text-body-medium text-on-surface-variant">{tb('Scegli i giorni su cui copiare pasti e alimenti. I giorni scelti verranno <b>sostituiti</b>.')}</p>
      {members.length > 1 && (
        <div className="mt-3">
          <p className="label !mt-0">{t('Persona')}</p>
          <MemberPills members={members} value={toMemberId} onChange={onChangeMember} />
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {selectableDays.map((d) => (
          <Chip key={d} selected={targets.includes(d)} onClick={() => toggle(d)}>{dayShort(d)}</Chip>
        ))}
      </div>
      <button type="button" className="btn btn-text state mt-3" onClick={() => setTargets(selectableDays)}>{t('Seleziona tutti')}</button>
    </Sheet>
  )
}

/* ---------------- Copia un singolo pasto su altri giorni / membri ---------------- */
export function CopyMealSheet({ open, onClose, memberId, from, meal }: {
  open: boolean; onClose: () => void; memberId: string; from: DayIndex; meal: { id: string; name: string }
}) {
  const { members, commit } = useStore()
  const { showToast, weekStart } = useUi()
  const [targets, setTargets] = useState<DayIndex[]>([])
  const [toMemberId, setToMemberId] = useState(memberId)
  useEffect(() => {
    if (open) { setTargets([]); setToMemberId(memberId) }
  }, [open, from, memberId, meal.id])
  const sameMember = toMemberId === memberId
  const selectableDays = DAY_INDEXES.filter((d) => !sameMember || d !== from)
  const toggle = (d: DayIndex) => setTargets((t) => (t.includes(d) ? t.filter((x) => x !== d) : [...t, d]))
  const onChangeMember = (id: string) => {
    setToMemberId(id)
    if (id === memberId) setTargets((prev) => prev.filter((d) => d !== from))
  }
  return (
    <Sheet open={open} onClose={onClose} title={t('Copia «{name}»', { name: meal.name })}
      footer={<button className="sheet-action state" disabled={targets.length === 0}
        onClick={() => { commit((d) => copyMeal(d, memberId, from, meal.id, targets, weekStart, toMemberId)); showToast(tp(targets.length, 'Pasto copiato su {n} giorno', 'Pasto copiato su {n} giorni', { n: targets.length })); onClose() }}>
        {targets.length ? tp(targets.length, 'Copia su {n} giorno', 'Copia su {n} giorni', { n: targets.length }) : t('Copia su …')}
      </button>}>
      <p className="text-body-medium text-on-surface-variant">{t('Se nel giorno scelto c\'è già un pasto con lo stesso nome, i suoi alimenti verranno sostituiti.')}</p>
      {members.length > 1 && (
        <div className="mt-3">
          <p className="label !mt-0">{t('Persona')}</p>
          <MemberPills members={members} value={toMemberId} onChange={onChangeMember} />
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {selectableDays.map((d) => (
          <Chip key={d} selected={targets.includes(d)} onClick={() => toggle(d)}>{dayShort(d)}</Chip>
        ))}
      </div>
      <button type="button" className="btn btn-text state mt-3" onClick={() => setTargets(selectableDays)}>{t('Seleziona tutti')}</button>
    </Sheet>
  )
}
