import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Add, Check, Close, ContentCopy, Delete, Pill, Send, Undo, Warning } from './icons'
import { Chip, ConfirmButton, Sheet, TextField, Toggle } from './ui'
import { MemberPills } from './MemberPills'
import { WidgetCard } from './WidgetCard'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { useActiveMember } from '../state/hooks'
import { engine } from '../sync/engine'
import { pushConfigured, testOutcome } from '../sync/push'
import { savedToken, testReminder, triggerUrl } from '../sync/reminders'
import {
  DEFAULT_LOW_AT, addExtraDose, adherence, deleteSupplement, dosesOn, intakesOf, isLow, lastIntake, saveSupplement, setDoseTaken, stockLeft, supplementsOf, undoIntake,
  type Dose,
} from '../services/supplements'
import type { Supplement, SupplementIcon } from '../types'
import { DAY_INDEXES } from '../types'
import { parseIso, todayIso } from '../lib/weeks'
import { dayShort, locale, t, tp } from '../i18n'

const SUPPLEMENT_ICONS: { id: SupplementIcon; label: string }[] = [
  { id: 'pill', label: 'Capsula' },
  { id: 'tablet', label: 'Compressa' },
  { id: 'powder', label: 'Misurino' },
  { id: 'drop', label: 'Gocce' },
  { id: 'liquid', label: 'Liquido' },
]

export function SupplementIconView({ icon = 'pill', size = 20, className = '' }: { icon?: SupplementIcon; size?: number; className?: string }) {
  if (icon === 'tablet') {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden className={`shrink-0 ${className}`}>
        <circle cx="12" cy="12" r="8.5" />
        <line x1="6.5" y1="15.5" x2="17.5" y2="8.5" />
      </svg>
    )
  }
  if (icon === 'powder') {
    // misurino (scoop) con cumulo di polvere
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${className}`}>
        <path d="M4.5 11.5h9a1 1 0 0 1 1 1v2.5a4.5 4.5 0 0 1-9 0V12.5a1 1 0 0 1 1-1Z" />
        <path d="M14.5 12.5h5.5a1 1 0 0 1 0 2h-5.5" />
        <path d="M5.5 11.5c1-2.6 2.5-3.8 4-3.8s3 1.2 4 3.8" />
      </svg>
    )
  }
  if (icon === 'drop') {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${className}`}>
        <path d="M12 3.5c3.8 4.9 6 8.1 6 11a6 6 0 1 1-12 0c0-2.9 2.2-6.1 6-11Z" />
      </svg>
    )
  }
  if (icon === 'liquid') {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${className}`}>
        <path d="M9.5 3.5h5M10.5 3.5v3l-3 3.5a2 2 0 0 0-.5 1.3V19a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-7.7a2 2 0 0 0-.5-1.3l-3-3.5v-3" />
        <path d="M7.5 14h9" />
      </svg>
    )
  }
  return <Pill size={size} className={className} />
}

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
const whenLabel = (iso: string) => {
  const d = new Date(iso)
  const day = d.toDateString() === new Date().toDateString() ? t('oggi') : d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })
  return `${day} · ${hhmm(iso)}`
}
const daysLabel = (s: Supplement) => (s.days.length === 0 ? t('Ogni giorno') : s.days.map((d) => dayShort(d)).join(' '))
const timesLabel = (s: Supplement) => (s.times.length ? s.times.join(' · ') : t('Senza orario'))

/** Ora da registrare quando si segna una dose di un giorno passato: l'orario previsto di quel giorno (o mezzogiorno). */
function takenAtFor(date: string, time: string | null): string {
  if (date >= todayIso()) return new Date().toISOString()
  const d = parseIso(date)
  const [h, m] = (time ?? '12:00').split(':').map(Number)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}

/* =============== Oggi: cosa prendere =============== */

export function SupplementsToday({ memberId, date }: { memberId: string; date: string }) {
  const { db, commit } = useStore()
  const { showToast } = useUi()
  const [edit, setEdit] = useState<Supplement | null>(null)
  const [adding, setAdding] = useState(false)
  const doses = dosesOn(db, memberId, date)
  if (doses.length === 0) return null
  const future = date > todayIso()
  const taken = doses.filter((d) => d.taken).length
  const toggle = (d: Dose) => {
    commit((x) => setDoseTaken(x, d.supplement, date, d.slot, !d.taken, takenAtFor(date, d.time)))
    showToast(d.taken ? t('«{name}» segnato come non preso', { name: d.supplement.name }) : t('«{name}» preso', { name: d.supplement.name }))
  }
  return (
    <section className="card card-filled overflow-hidden md:col-span-2 xl:col-span-3" data-testid="supplements-today" id="integratori">
      <header className="flex min-h-[56px] items-center gap-3 px-4 pt-2 text-label-large text-on-surface-variant">
        <Pill size={20} className="shrink-0 text-primary" />
        <span className="text-title-medium text-on-surface">{t('Integratori')}</span>
        <span className="ml-auto tabular-nums">{t('{a}/{b} presi', { a: taken, b: doses.length })}</span>
        <button type="button" className="icon-btn state" aria-label={t('Aggiungi integratore')} onClick={() => setAdding(true)}><Add size={20} /></button>
      </header>
      <ul className="pb-2">
        {doses.map((d) => {
          const low = isLow(db, d.supplement)
          return (
            <li key={`${d.supplement.id}|${d.slot}`} className="flex items-center gap-1 pr-3">
              <button className={`state flex min-h-[56px] min-w-0 flex-1 items-center gap-3 py-2 pl-4 text-left ${d.taken ? 'opacity-70' : ''}`} onClick={() => setEdit(d.supplement)} aria-label={t('Dettagli di {name}', { name: d.supplement.name })}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
                  <SupplementIconView icon={d.supplement.icon} size={20} />
                </span>
                <span className="w-12 shrink-0 text-body-medium tabular-nums text-on-surface-variant">{d.time ?? '—'}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-body-large ${d.taken ? 'line-through' : ''}`}>{d.supplement.name}</span>
                  <span className="block truncate text-body-medium text-on-surface-variant">
                    {[d.supplement.dose, d.taken && d.log ? t('preso alle {time}', { time: hhmm(d.log.takenAt) }) : null].filter(Boolean).join(' · ')}
                    {low && <span className="ml-1 font-medium text-error">· {t('sta finendo')}</span>}
                  </span>
                </span>
              </button>
              <motion.button whileTap={{ scale: 0.82 }} role="checkbox" aria-checked={d.taken} disabled={future}
                aria-label={t(d.taken ? '{name}: preso' : '{name}: da prendere', { name: d.supplement.name })} onClick={() => toggle(d)}
                className={`icon-btn state ${d.taken ? 'icon-btn-filled' : 'icon-btn-tonal'}`}>
                <Check />
              </motion.button>
            </li>
          )
        })}
      </ul>
      <SupplementSheet open={!!edit || adding} onClose={() => { setEdit(null); setAdding(false) }} memberId={memberId} supplement={edit ?? undefined} />
    </section>
  )
}

/* =============== Impostazioni: elenco =============== */

export function SupplementsSection() {
  const { db, members, me, prefs } = useStore()
  const { setMemberId } = useUi()
  const member = useActiveMember()
  const [sheet, setSheet] = useState<{ s?: Supplement } | null>(null)
  const list = supplementsOf(db, member.id)
  const mine = me?.id === member.id
  const anyRemind = list.some((s) => s.remind && !s.paused)
  return (
    <div className="space-y-3 text-body-medium">
      <p className="text-on-surface-variant">{t('Vitamine, proteine, magnesio…: quando prenderli, cosa hai già preso e quante dosi restano. I promemoria arrivano come notifica a chi li prende.')}</p>
      <MemberPills members={members} value={member.id} onChange={setMemberId} />
      {anyRemind && mine && (!pushConfigured() || !prefs.pushEnabled) && (
        <p className="note-info">{t('Per ricevere i promemoria attiva le notifiche di questo dispositivo (sezione Notifiche).')}</p>
      )}
      {anyRemind && !mine && (
        <p className="note">{t('I promemoria arrivano sui dispositivi di {name}, quando apre l\'app con il suo account.', { name: member.name })}</p>
      )}
      <ul className="space-y-2">
        {list.map((s) => {
          const left = stockLeft(db, s)
          const last = lastIntake(db, s.id)
          return (
            <li key={s.id}>
              <button className={`box state w-full text-left ${s.paused ? 'opacity-70' : ''}`} onClick={() => setSheet({ s })}>
                <span className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
                    <SupplementIconView icon={s.icon} size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate font-medium">{s.name}{s.dose ? <span className="font-normal text-on-surface-variant"> · {s.dose}</span> : null}</span>
                      {s.paused && <span className="text-body-small text-on-surface-variant">{t('In pausa')}</span>}
                    </span>
                    <span className="mt-0.5 block text-body-small text-on-surface-variant">{timesLabel(s)} · {daysLabel(s)}{s.remind && !s.paused ? ` · ${t('promemoria attivo')}` : ''}</span>
                    <span className="mt-0.5 block text-body-small text-on-surface-variant">
                      {last ? t('Ultima volta: {when}', { when: whenLabel(last.takenAt) }) : t('Mai preso finora')}
                      {left !== null && <span className={isLow(db, s) ? 'font-medium text-error' : ''}> · {tp(left, '{n} dose rimasta', '{n} dosi rimaste', { n: left })}</span>}
                    </span>
                  </span>
                </span>
              </button>
            </li>
          )
        })}
        {list.length === 0 && <li className="note">{t('Nessun integratore per {name}.', { name: member.name })}</li>}
      </ul>
      <button className="btn btn-filled state w-full" onClick={() => setSheet({})}><Add size={20} />{t('Aggiungi integratore')}</button>
      <details className="note">
        <summary className="cursor-pointer font-medium">{t('Promemoria dalle automazioni dell\'iPhone')}</summary>
        <p className="mt-2 text-on-surface-variant">{t('Puoi far arrivare il promemoria di un integratore quando succede qualcosa (fine dell\'allenamento, sveglia spenta, arrivo a casa…): nella sezione «Promemoria pasti» crea il tuo indirizzo personale, poi in «Pasto di questa automazione» scegli l\'integratore e usa quell\'indirizzo in un\'automazione dell\'app Comandi. Lo trovi anche nei dettagli di ogni integratore.')}</p>
      </details>
      {mine && <WidgetCard />}
      <SupplementSheet open={!!sheet} onClose={() => setSheet(null)} memberId={member.id} supplement={sheet?.s} />
    </div>
  )
}

/* =============== Foglio: crea, modifica, storico =============== */

interface Form { name: string; icon: SupplementIcon; dose: string; times: string[]; days: number[]; remind: boolean; paused: boolean; stock: string; lowAt: string; notes: string }

export function SupplementSheet({ open, onClose, memberId, supplement }: { open: boolean; onClose: () => void; memberId: string; supplement?: Supplement }) {
  const { db, commit, me, sync } = useStore()
  const { showToast } = useUi()
  const s = supplement ? db.supplements[supplement.id] ?? supplement : undefined
  const [f, setF] = useState<Form>(() => blank())
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)
  useEffect(() => {
    if (!open) return
    setMsg(null)
    setF(s ? {
      name: s.name, icon: s.icon ?? 'pill', dose: s.dose ?? '', times: [...s.times], days: [...s.days], remind: s.remind, paused: !!s.paused,
      stock: stockLeft(db, s)?.toString() ?? '', lowAt: s.lowAt?.toString() ?? '', notes: s.notes ?? '',
    } : blank())
  }, [open, s?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }))
  const toggleDay = (d: number) => f.days.length === 1 && f.days[0] === d ? undefined : set({ days: f.days.length === 0 ? DAY_INDEXES.filter((x) => x !== d) : f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d].sort() })
  const shownDays = f.days.length ? f.days : DAY_INDEXES
  const stockNum = f.stock.trim() === '' ? null : Number(f.stock.replace(',', '.'))
  const valid = !!f.name.trim() && (stockNum === null || (Number.isFinite(stockNum) && stockNum >= 0))

  const save = () => {
    if (!valid) return
    const lowAt = Number(f.lowAt)
    commit((d) => saveSupplement(d, memberId, {
      name: f.name, icon: f.icon, dose: f.dose, times: f.times, days: f.days.length === 7 ? [] : f.days, remind: f.remind, paused: f.paused,
      lowAt: Number.isFinite(lowAt) && lowAt > 0 ? lowAt : undefined, notes: f.notes, stockNow: stockNum,
    }, s?.id).db)
    showToast(s ? t('Integratore aggiornato') : t('Integratore aggiunto'))
    onClose()
  }

  const intakes = useMemo(() => (s ? intakesOf(db, s.id).slice(0, 20) : []), [db, s])
  const week = s ? adherence(db, s, 7) : null
  const month = s ? adherence(db, s, 30) : null
  const token = sync.fileId ? savedToken(sync.fileId) : null
  const mine = !!me && me.id === memberId

  const test = async () => {
    setMsg(null)
    try {
      const auth = engine.currentToken()
      if (!auth || !sync.fileId) throw new Error(t('Sessione Google scaduta: riconnettiti e riprova.'))
      const r = await testReminder(sync.fileId, auth, '', s!.name)
      const o = testOutcome({ ok: true, sent: r.sent, failed: r.failed, removed: r.removed, codes: r.codes ?? [] })
      setMsg({ text: `${o.text}${r.sent > 0 ? ` «${r.preview.title}: ${r.preview.body}»` : ''}`, bad: o.bad })
    } catch (e) { setMsg({ text: e instanceof Error ? e.message : String(e), bad: true }) }
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(triggerUrl(token!, `supp:${s!.name}`)); setMsg({ text: t('Indirizzo copiato.') }) } catch { setMsg({ text: t('Non riesco a copiare: tieni premuto sull\'indirizzo e copialo a mano.'), bad: true }) }
  }

  return (
    <Sheet open={open} onClose={onClose} title={s ? s.name : t('Nuovo integratore')}
      action={{ label: s ? t('Salva') : t('Aggiungi'), name: s ? undefined : t('Aggiungi integratore'), disabled: !valid, onClick: save }}>
      {s && (
        <section className="box mb-4 text-body-medium" data-testid="supplement-history">
          <div className="grid grid-cols-3 divide-x divide-outline-variant text-center">
            <div><p className="text-body-small text-on-surface-variant">{t('Ultima volta')}</p><p className="font-medium">{intakes[0] ? whenLabel(intakes[0].takenAt) : '—'}</p></div>
            <div><p className="text-body-small text-on-surface-variant">{t('7 giorni')}</p><p className="font-medium tabular-nums">{week!.due ? `${week!.taken}/${week!.due}` : '—'}</p></div>
            <div><p className="text-body-small text-on-surface-variant">{t('30 giorni')}</p><p className="font-medium tabular-nums">{month!.due ? `${month!.taken}/${month!.due}` : '—'}</p></div>
          </div>
          <button className="btn btn-tonal state mt-3 w-full" onClick={() => { commit((d) => addExtraDose(d, s)); showToast(t('«{name}» preso', { name: s.name })) }}><Check size={20} />{t('Segna una dose adesso')}</button>
          {intakes.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-label-medium text-on-surface-variant">{t('Storico delle assunzioni')}</summary>
              <ul className="mt-1 divide-y divide-outline-variant">
                {intakes.map((l) => (
                  <li key={l.key} className="flex items-center gap-2 py-1.5 text-body-small">
                    <span className="flex-1">{whenLabel(l.takenAt)}{l.slot.startsWith('x') ? ` · ${t('dose in più')}` : ''}</span>
                    <button className="icon-btn state" aria-label={t('Annulla questa assunzione')} onClick={() => commit((d) => undoIntake(d, l.key))}><Undo size={18} /></button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      <TextField label={t('Nome')} value={f.name} placeholder={t('es. Vitamina D')} onChange={(e) => set({ name: e.target.value })} />
      {!s && (
        <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
          {['Vitamina D', 'Omega 3', 'Magnesio', 'Proteine', 'Creatina', 'Ferro'].map((n) => <Chip key={n} onClick={() => set({ name: t(n) })}>{t(n)}</Chip>)}
        </div>
      )}
      <label className="label">{t('Icona')}</label>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {SUPPLEMENT_ICONS.map(({ id, label }) => (
          <Chip key={id} selected={f.icon === id} leading={<SupplementIconView icon={id} size={18} />} onClick={() => set({ icon: id })}>{t(label)}</Chip>
        ))}
      </div>
      <TextField label={t('Dose')} className="mt-4" value={f.dose} placeholder={t('es. 1 compressa, 5 g')} onChange={(e) => set({ dose: e.target.value })} />

      <label className="label">{t('Orari')}</label>
      <ul className="space-y-2">
        {f.times.map((time, i) => (
          <li key={i} className="flex items-center gap-2">
            <TextField type="time" className="w-40" label={t('Orario {n}', { n: i + 1 })} value={time} onChange={(e) => e.target.value && set({ times: f.times.map((x, j) => (j === i ? e.target.value : x)) })} />
            <button className="icon-btn state" aria-label={t('Rimuovi orario {time}', { time })} onClick={() => set({ times: f.times.filter((_, j) => j !== i), remind: f.times.length > 1 && f.remind })}><Close size={20} /></button>
          </li>
        ))}
      </ul>
      {f.times.length === 0 && <p className="text-body-small text-on-surface-variant">{t('Senza orario: compare tra le cose da prendere ogni giorno scelto, senza promemoria a orario.')}</p>}
      {f.times.length < 6 && <button type="button" className="btn btn-tonal state mt-2" onClick={() => set({ times: [...f.times, f.times.length ? '20:00' : '08:00'] })}><Add size={20} />{t('Aggiungi orario')}</button>}

      <label className="label">{t('Giorni')}</label>
      <div className="grid grid-cols-7 gap-1" role="group" aria-label={t('Giorni')}>
        {DAY_INDEXES.map((d) => {
          const on = shownDays.includes(d)
          return <button key={d} type="button" aria-pressed={on} onClick={() => toggleDay(d)} className="day state" data-on={on}>{dayShort(d)}</button>
        })}
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <span>
          <span className="block font-medium">{t('Promemoria')}</span>
          <span className="block text-body-small text-on-surface-variant">{f.times.length ? t('Una notifica a ogni orario, se non l\'hai già preso.') : t('Aggiungi almeno un orario.')}</span>
        </span>
        <Toggle checked={f.remind && f.times.length > 0} onChange={(v) => f.times.length && set({ remind: v })} label={t('Promemoria')} />
      </div>
      {f.remind && !mine && <p className="mt-1 text-body-small text-on-surface-variant">{t('Il promemoria arriva sui dispositivi di chi prende l\'integratore, quando apre l\'app con il suo account.')}</p>}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div>
          <TextField label={t('Dosi rimaste')} inputMode="numeric" value={f.stock} placeholder={t('non contare')} onChange={(e) => set({ stock: e.target.value })} />
        </div>
        <div>
          <TextField label={t('Avvisami sotto')} inputMode="numeric" value={f.lowAt} placeholder={String(DEFAULT_LOW_AT)} disabled={f.stock.trim() === ''} onChange={(e) => set({ lowAt: e.target.value })} />
        </div>
      </div>
      {s && isLow(db, s) && <p className="mt-2 flex items-center gap-1.5 text-body-small font-medium text-error"><Warning size={18} />{t('Sta per finire: ricordati di ricomprarlo.')}</p>}

      <TextField label={t('Note')} className="mt-4" value={f.notes} placeholder={t('es. a stomaco pieno')} onChange={(e) => set({ notes: e.target.value })} />

      {s && (
        <>
          <div className="mt-6 flex items-center justify-between gap-3">
            <span className="font-medium">{t('In pausa')}</span>
            <Toggle checked={f.paused} onChange={(v) => set({ paused: v })} label={t('In pausa')} />
          </div>
          {mine && s.remind && pushConfigured() && (
            <button className="btn btn-tonal state mt-4 w-full" onClick={() => void test()}><Send size={20} />{t('Invia un promemoria di prova')}</button>
          )}
          {mine && token && (
            <div className="box mt-3">
              <p className="mb-1 text-label-medium text-on-surface-variant">{t('Indirizzo per le automazioni di Comandi (non condividerlo)')}</p>
              <p data-testid="supp-reminder-url" className="break-all font-mono text-body-small">{triggerUrl(token, `supp:${s.name}`)}</p>
              <button className="btn btn-tonal state mt-2 w-full" onClick={() => void copy()}><ContentCopy size={20} />{t('Copia indirizzo')}</button>
            </div>
          )}
          {msg && <p role="status" className={`mt-2 text-body-medium ${msg.bad ? 'font-medium text-error' : 'text-on-surface-variant'}`}>{msg.text}</p>}
          <ConfirmButton className="btn btn-danger mt-4" title={t('Eliminare l\'integratore?')} text={t('Verrà tolto dall\'elenco insieme ai suoi promemoria.')} label={<><Delete size={20} />{t('Elimina integratore')}</>}
            onConfirm={() => { commit((d) => deleteSupplement(d, s.id)); onClose() }} />
        </>
      )}
    </Sheet>
  )
}

const blank = (): Form => ({ name: '', icon: 'pill', dose: '', times: ['08:00'], days: [], remind: true, paused: false, stock: '', lowAt: '', notes: '' })
