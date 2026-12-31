import { useMemo, useRef, useState } from 'react'
import { APP_VERSION, DUOAPPS_URL, ISSUES_URL } from '../lib/version'
import { Add, Alarm, Campaign, ChevronRight, Cloud, DataObject, Database, Delete, ExpandMore, Group, Info, Link, Notifications, OpenInNew, Palette, Pill, Restaurant, VerifiedUser } from '../components/icons'
import { Accordion, Chip, ConfirmButton, PageHeader, Sheet, TextField } from '../components/ui'
import { HeaderActions } from '../components/Chrome'
import { MascotPeek } from '../components/Mascots'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import type { FoodCatalogItem } from '../types'
import { deleteFood, foodUsage, keepBoth, liveFoods, mergeFoods, removeVariant, setVariant, updateFood } from '../services/dbOps'
import { variantsOf } from '../services/variants'
import { FoodInput } from '../components/FoodInput'
import { RemindersCard } from '../components/RemindersCard'
import { SupplementsSection } from '../components/Supplements'
import { supplementsOf } from '../services/supplements'
import { toBase } from '../lib/units'
import { parseDb } from '../services/dbSchema'
import { findDuplicatePairs, FOOD_CATEGORIES, normalizeName, searchFoods } from '../lib/foodMatch'
import { COMMON_UNITS } from '../lib/units'
import { downloadJson, readFileText } from '../lib/files'
import { THEME_NAME, getTheme } from '../lib/theme'
import { FamilyCard } from '../components/FamilyCard'
import { AppearanceCard } from '../components/AppearanceCard'
import { MemberPills } from '../components/MemberPills'
import { PlanJsonCard } from '../components/PlanJsonCard'
import { useActiveMember } from '../state/hooks'
import { LANG_NAME, getLangPref, useLang } from '../i18n'
import { SyncCard } from '../components/SyncCard'
import { NotificationsCard } from '../components/NotificationsCard'
import { t, tp } from '../i18n'

/** Impostazioni: stessa struttura di MoneyDuo e Clean Duo (Aspetto sotto i gattini, Famiglia, Sincronizzazione e account, Notifiche, …). */
export function SettingsView() {
  useLang()
  const [, refresh] = useState(0) // il riepilogo di Aspetto legge tema e lingua dal dispositivo: si ridisegna a ogni cambio
  const { db, members, sync, prefs } = useStore()
  const { setMemberId, setWhatsNew, setTab, settingsFrom, syncDetails, setSyncDetails } = useUi()
  const member = useActiveMember()
  const foods = liveFoods(db)
  const lp = getLangPref()
  const themeLabel = t(THEME_NAME[getTheme()])
  const syncSummary = `${t(SYNC_LABEL[sync.status])}${sync.email ? ` · ${sync.email}` : ''}`
  return (
    <>
      <PageHeader title={t('Impostazioni')} onBack={() => setTab(settingsFrom)} right={<HeaderActions />} />
      <div className="space-y-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-3 lg:space-y-0">
        <div className="lg:col-span-2">
        <MascotPeek kind="pair">
          <Accordion id="look" title={t('Aspetto')} icon={<Palette />} summary={`${themeLabel} · ${lp === 'auto' ? t('Automatico') : LANG_NAME[lp]}`}>
            <AppearanceCard onChange={() => refresh((n) => n + 1)} />
          </Accordion>
        </MascotPeek>
        </div>

        <Accordion id="family" mascot="pair-cooking" title={t('Famiglia')} icon={<Group />} summary={`${db.houseName} · ${tp(members.length, '{n} membro', '{n} membri', { n: members.length })}`}>
          <FamilyCard />
        </Accordion>

        <Accordion id="sync" mascot="pair-cloud" title={t('Sincronizzazione e account')} icon={<Cloud />} summary={syncSummary} reveal={syncDetails} onReveal={() => setSyncDetails(false)}>
          <SyncCard />
        </Accordion>

        <Accordion id="notif" mascot="mochi-sleep" title={t('Notifiche')} icon={<Notifications />} summary={prefs.systemNotif || prefs.pushEnabled ? t('Attive su questo dispositivo') : t('Disattivate (solo la campanella)')}>
          <NotificationsCard />
        </Accordion>

        <Accordion id="reminders" mascot="zenitsu-alarm" title={t('Promemoria pasti')} icon={<Alarm />} summary={t('A un orario o a un evento (automazione iPhone)')}>
          <RemindersCard />
        </Accordion>

        <Accordion id="supplements" mascot="mochi-milk" title={t('Integratori')} icon={<Pill />} summary={(() => { const n = supplementsOf(db, member.id).length; return n ? tp(n, '{n} integratore di {name}', '{n} integratori di {name}', { n, name: member.name }) : t('Promemoria e registro di quando li prendi') })()}>
          <SupplementsSection />
        </Accordion>

        <Accordion id="catalog" mascot="mochi-scale" title={t('Catalogo alimenti')} icon={<Restaurant />} summary={t('{n} alimenti condivisi', { n: foods.length })}>
          <CatalogSection />
        </Accordion>

        <Accordion id="plan" mascot="mochi-list" title={t('Piano alimentare (JSON)')} icon={<DataObject />} summary={t('Importa ed esporta il piano settimanale')}>
          <MemberPills members={members} value={member.id} onChange={setMemberId} />
          <PlanJsonCard bare />
        </Accordion>

        <Accordion id="data" mascot="zenitsu-pantry" title={t('Backup e dati')} icon={<Database />} summary={t('{a} alimenti · {b} membri', { a: foods.length, b: members.length })}>
          <DataSection />
        </Accordion>

        <div className="lg:col-span-2">
          <Accordion id="about" mascot="pair" title={t('Info sull’app')} icon={<Info />} summary={t('Versione {v}', { v: APP_VERSION })}>
            <AboutSection onWhatsNew={() => setWhatsNew('all')} />
          </Accordion>
        </div>

        <p className="flex gap-2 px-1 pb-4 text-body-small text-on-surface-variant lg:col-span-2"><VerifiedUser size={20} className="shrink-0" /><span>{t('I dati restano nel tuo Google Drive e su questo dispositivo. Il server della famiglia (il tuo Cloudflare Worker) li fa solo transitare per gli invitati e non li conserva.')} · Meal Duo · <a className="font-medium text-primary underline" href={import.meta.env.BASE_URL + 'privacy.html'}>{t('Informativa sulla privacy')}</a> · <a className="font-medium text-primary underline" href={import.meta.env.BASE_URL + 'termini.html'}>{t('Condizioni d’uso')}</a> · <a className="font-medium text-primary underline" href={ISSUES_URL} target="_blank" rel="noopener noreferrer" data-testid="privacy-contact">{t('Contatti e segnalazioni')}</a></span></p>
      </div>
    </>
  )
}

const SYNC_LABEL: Record<string, string> = { off: 'Non collegato', auth: 'Riconnessione necessaria', pending: 'Da sincronizzare', syncing: 'Sincronizzazione…', synced: 'Sincronizzato', offline: 'Offline', error: 'Errore' }

/* =============== Info sull'app =============== */
const ABOUT_ROW = 'state flex min-h-[72px] w-full items-center gap-4 px-4 py-2 text-left'

/** Versione, novità e pagina delle app Duo: stessa sezione di Money Duo e Clean Duo. */
function AboutSection({ onWhatsNew }: { onWhatsNew: () => void }) {
  return (
    <div data-testid="app-info">
      <p className="text-title-medium">Meal Duo</p>
      <p className="text-body-medium text-on-surface-variant" data-testid="app-version">{t('Versione {v}', { v: APP_VERSION })}</p>
      <div className="-mx-4 -mb-4 mt-2">
        <button type="button" className={ABOUT_ROW} onClick={onWhatsNew}>
          <Campaign className="text-on-surface-variant" />
          <span className="min-w-0 flex-1"><span className="block text-body-large">{t('Novità')}</span><span className="block text-body-medium text-on-surface-variant">{t('Cosa è cambiato negli ultimi aggiornamenti')}</span></span>
          <ChevronRight className="text-on-surface-variant" />
        </button>
        <a className={ABOUT_ROW} href={DUOAPPS_URL} target="_blank" rel="noopener noreferrer" data-testid="duoapps-link">
          <Link className="text-on-surface-variant" />
          <span className="min-w-0 flex-1"><span className="block text-body-large">{new URL(DUOAPPS_URL).host}</span><span className="block text-body-medium text-on-surface-variant">{t('Zenitsu, Mochi e tutte le app Duo')}</span></span>
          <OpenInNew className="text-on-surface-variant" />
        </a>
      </div>
    </div>
  )
}

/* =============== Catalogo alimenti =============== */
function CatalogSection() {
  const { db, commit } = useStore()
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<FoodCatalogItem | null>(null)
  const foods = liveFoods(db)
  const list = useMemo(() => (q.trim() ? searchFoods(foods, q, 40) : [...foods].sort((a, b) => a.name.localeCompare(b.name, 'it'))), [foods, q])
  const allDupes = useMemo(() => findDuplicatePairs(foods), [foods])
  const dupes = allDupes.slice(0, 5)
  const [dupesOpen, setDupesOpen] = useState<boolean>(() => { try { return localStorage.getItem('mealduo:acc:dupes') !== '0' } catch { return true } })
  const toggleDupes = () => { setDupesOpen(!dupesOpen); try { localStorage.setItem('mealduo:acc:dupes', dupesOpen ? '0' : '1') } catch { /* ignore */ } }
  const { showToast } = useUi()
  const current = edit ? db.foodCatalog.find((f) => f.id === edit.id && !f.deleted) : undefined

  return (
    <div>
      {dupes.length > 0 && (
        <div className="box mb-4">
          <button type="button" className="state -m-2 flex w-[calc(100%+16px)] items-center justify-between gap-2 rounded-sm p-2 text-left" aria-expanded={dupesOpen} onClick={toggleDupes}>
            <span className="min-w-0">
              <span className="block text-title-small">{t('Possibili duplicati')} ({allDupes.length})</span>
              {dupesOpen && <span className="block text-body-small text-on-surface-variant">{t('Unirli fa sommare correttamente le quantità nella spesa.')}</span>}
            </span>
            <ExpandMore size={20} className={`shrink-0 text-on-surface-variant transition-transform ${dupesOpen ? 'rotate-180' : ''}`} />
          </button>
          {dupesOpen && <ul className="mt-3 space-y-3">
            {dupes.map(([a, b]) => (
              <li key={a.id + b.id} className="border-t border-outline-variant pt-3 text-body-medium">
                <p className="font-medium">«{a.name}» ≈ «{b.name}»</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <ConfirmButton className="btn btn-tonal" label={t('Tieni «{name}»', { name: a.name })} title={t('Tenere «{name}»?', { name: a.name })} text={t('«{name}» verrà unito e sparirà dal catalogo.', { name: b.name })} onConfirm={() => commit((d) => mergeFoods(d, a.id, b.id))} />
                  <ConfirmButton className="btn btn-tonal" label={t('Tieni «{name}»', { name: b.name })} title={t('Tenere «{name}»?', { name: b.name })} text={t('«{name}» verrà unito e sparirà dal catalogo.', { name: a.name })} onConfirm={() => commit((d) => mergeFoods(d, b.id, a.id))} />
                </div>
                <button type="button" className="btn btn-text state mt-1 w-full" onClick={() => { commit((d) => keepBoth(d, a.id, b.id)); showToast(t('Alimenti tenuti separati')) }}>{t('Sono diversi: tieni entrambi')}</button>
              </li>
            ))}
          </ul>}
        </div>
      )}
      <TextField search value={q} placeholder={t('Cerca nel catalogo')} onChange={(e) => setQ(e.target.value)} aria-label={t('Cerca alimento')} />
      <ul className="-mx-4 mt-2">
        {list.map((f) => (
          <li key={f.id}>
            <button className="state flex min-h-[72px] w-full items-center justify-between gap-4 px-4 py-2 text-left" onClick={() => setEdit(f)}>
              <span className="min-w-0"><span className="block truncate text-body-large">{f.name}</span><span className="block text-body-medium text-on-surface-variant">{t(f.category)} · {f.unit}</span></span>
              <span className="shrink-0 text-label-small text-on-surface-variant">{tp(foodUsage(db, f.id), '{n} uso', '{n} usi', { n: foodUsage(db, f.id) })}</span>
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="py-4 text-center text-body-medium text-on-surface-variant">{t('Nessun alimento')}</li>}
      </ul>
      <FoodSheet food={current} onClose={() => setEdit(null)} />
    </div>
  )
}

function FoodSheet({ food, onClose }: { food?: FoodCatalogItem; onClose: () => void }) {
  const { db, commit } = useStore()
  const { showToast } = useUi()
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('g')
  const [category, setCategory] = useState<FoodCatalogItem['category']>('Dispensa')
  const [aliases, setAliases] = useState('')
  const [mergeQ, setMergeQ] = useState('')
  const [seeded, setSeeded] = useState('')
  const [varName, setVarName] = useState('')
  const [varId, setVarId] = useState<string | undefined>()
  const [varAmount, setVarAmount] = useState('100')
  const [varTo, setVarTo] = useState('')
  if (food && seeded !== food.id) { setSeeded(food.id); setVarName(''); setVarId(undefined); setVarAmount(toBase(1, food.unit).unit === 'pz' ? '1' : '100'); setVarTo(''); setName(food.name); setUnit(food.unit); setCategory(food.category); setAliases((food.aliases ?? []).join(', ')); setMergeQ('') }
  if (!food && seeded) setSeeded('')
  const usage = food ? foodUsage(db, food.id) : 0
  const variants = food ? variantsOf(db, food.id) : []
  const varFood = varId ? liveFoods(db).find((f) => f.id === varId) : undefined
  const a = Number(varAmount.replace(',', '.')), b = Number(varTo.replace(',', '.'))
  const canAddVariant = !!food && !!varFood && a > 0 && b > 0
  const candidates = food && mergeQ.trim() ? searchFoods(liveFoods(db).filter((f) => f.id !== food.id), mergeQ, 4) : []
  const save = () => {
    if (!food || !name.trim()) return
    commit((d) => updateFood(d, food.id, { name: name.trim(), unit: unit.trim() || 'g', category, aliases: aliases.split(',').map((a) => a.trim()).filter((a) => a && normalizeName(a) !== normalizeName(name)) }))
    showToast(t('Alimento aggiornato'))
    onClose()
  }
  return (
    <Sheet open={!!food} onClose={onClose} title={t('Alimento')}
      action={{ label: t('Salva'), disabled: !name.trim(), onClick: save }}>
      <TextField label={t('Nome canonico')} className="mt-2" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid grid-cols-2 gap-3">
        <div><TextField label={t('Unità predefinita')} className="mt-4" list="catunits" value={unit} onChange={(e) => setUnit(e.target.value)} /><datalist id="catunits">{COMMON_UNITS.map((u) => <option key={u} value={u} />)}</datalist></div>
        <div className="mt-4 px-4 pt-2"><p className="text-body-small text-on-surface-variant">{t('Usi nei piani')}</p><p className="text-body-large">{usage}</p></div>
      </div>
      <label className="label">{t('Categoria')}</label>
      <div className="-mx-1 flex flex-wrap gap-2 px-1">{FOOD_CATEGORIES.map((c) => <Chip key={c} selected={category === c} onClick={() => setCategory(c)}>{t(c)}</Chip>)}</div>
      <TextField label={t('Sinonimi (separati da virgola)')} className="mt-4" value={aliases} placeholder={t('pollo, petto pollo')} onChange={(e) => setAliases(e.target.value)} />

      <label className="label">{t('Varianti')}</label>
      <p className="text-body-small text-on-surface-variant">{t('Alimenti che lo sostituiscono, con il fattore di conversione (es. 100 g di pasta = 120 g di riso). Valgono nei due sensi.')}</p>
      <ul className="mt-2 space-y-1.5">
        {variants.map((v) => (
          <li key={v.food.id} className="flex items-center justify-between gap-2 rounded-md border border-outline-variant py-1 pl-4 pr-2 text-body-medium">
            <span className="min-w-0">{v.own ? `${v.variant.amount} ${food?.unit} ${food?.name} = ${v.variant.variantAmount} ${v.food.unit} ${v.food.name}` : `${v.variant.variantAmount} ${food?.unit} ${food?.name} = ${v.variant.amount} ${v.food.unit} ${v.food.name}`}</span>
            <button className="icon-btn state" aria-label={t('Rimuovi variante {name}', { name: v.food.name })} onClick={() => commit((d) => removeVariant(d, food!.id, v.food.id))}><Delete size={20} /></button>
          </li>
        ))}
      </ul>
      <div className="mt-2">
        <FoodInput value={varName} catalog={liveFoods(db).filter((f) => f.id !== food?.id)} onChange={(x) => { setVarName(x); setVarId(undefined) }} onPick={(f) => { setVarName(f.name); setVarId(f.id) }} />
      </div>
      {varFood && (
        <>
          <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <div><TextField inputMode="decimal" help={`${food?.unit} ${food?.name}`} value={varAmount} onChange={(e) => setVarAmount(e.target.value)} aria-label={t('Quantità di {name}', { name: food?.name ?? '' })} /></div>
            <span className="pb-5 font-medium">=</span>
            <div><TextField inputMode="decimal" help={`${varFood.unit} ${varFood.name}`} value={varTo} placeholder="120" onChange={(e) => setVarTo(e.target.value)} aria-label={t('Quantità di {name}', { name: varFood.name })} /></div>
          </div>
          <button className="btn btn-tonal state mt-2 w-full" disabled={!canAddVariant}
            onClick={() => { commit((d) => setVariant(d, food!.id, varFood.id, a, b)); showToast(t('Variante salvata')); setVarName(''); setVarId(undefined); setVarTo('') }}><Add size={20} />{t('Aggiungi variante')}</button>
        </>
      )}

      <TextField label={t('Unisci un duplicato in «{name}»', { name: food?.name ?? '' })} className="mt-4" value={mergeQ} placeholder={t('Cerca l\'alimento duplicato')} onChange={(e) => setMergeQ(e.target.value)} />
      {candidates.map((c) => (
        <ConfirmButton key={c.id} className="btn btn-tonal mt-2 w-full" label={t('Unisci «{name}» qui', { name: c.name })} title={t('Unire «{name}»?', { name: c.name })} text={t('«{name}» verrà unito e sparirà dal catalogo.', { name: c.name })}
          onConfirm={() => { commit((d) => mergeFoods(d, food!.id, c.id)); showToast(t('Alimenti uniti')); setMergeQ('') }} />
      ))}
      {usage === 0 && <ConfirmButton className="btn btn-danger mt-4" title={t('Eliminare l\'alimento?')} text={t('Verrà tolto dal catalogo della famiglia.')} label={<><Delete size={20} />{t('Elimina dal catalogo')}</>} onConfirm={() => { commit((d) => deleteFood(d, food!.id)); onClose() }} />}
    </Sheet>
  )
}

/* =============== Dati =============== */
function DataSection() {
  const { db, startFresh, importDatabase } = useStore()
  const { showToast } = useUi()
  const file = useRef<HTMLInputElement>(null)
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn btn-tonal state" onClick={() => downloadJson('meal-duo-backup.json', db)}>{t('Backup JSON')}</button>
        <button className="btn btn-tonal state" onClick={() => file.current?.click()}>{t('Ripristina')}</button>
      </div>
      <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label={t('Ripristina da backup')}
        onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          try { importDatabase(parseDb(JSON.parse(await readFileText(f)))); showToast(t('Backup unito ai dati attuali')) } catch (err) { showToast((err as Error).message) }
          e.target.value = ''
        }} />
      <p className="mt-2 px-1 text-body-small text-on-surface-variant">{t('Il ripristino unisce il backup ai dati attuali (vince la modifica più recente per ogni elemento).')}</p>
      <ConfirmButton className="btn btn-danger mt-4 w-full" title={t('Ricominciare da zero?')} text={t('Membri, piani e catalogo verranno cancellati.')} label={<><Delete size={20} />{t('Ricomincia da zero')}</>} onConfirm={() => { startFresh(); showToast(t('Database svuotato')) }} />
    </div>
  )
}
