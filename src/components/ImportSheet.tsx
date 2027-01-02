import { useEffect, useMemo, useRef, useState } from 'react'
import { ContentCopy, Download, UploadFile } from './icons'
import { SelectField, Sheet, TextArea } from './ui'
import { MemberPills } from './MemberPills'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { planSettings } from '../services/planning'
import { currentWeekStart, dayIndexOf, shiftWeek, weekLabel, weekStartOf } from '../lib/weeks'
import { aiPlanPrompt, applyImport, parsePlanJson, planTemplate, type ImportTarget } from '../services/planIO'
import { copyText, downloadJson, readFileText } from '../lib/files'
import { tb } from '../i18n/rich'
import { dayShort, t, tp } from '../i18n'

/** Le date del file raggruppate per settimana: «4–10 gen: Lun, Mar». */
function byWeek(dates: string[]): [string, string[]][] {
  const out = new Map<string, string[]>()
  for (const d of dates) out.set(weekStartOf(d), [...(out.get(weekStartOf(d)) ?? []), dayShort(dayIndexOf(d))])
  return [...out]
}

/** Foglio di importazione del piano (JSON): scelta del membro e della settimana (se il file non ha date), file o testo, validazione, anteprima. Include i tracciati da scaricare. */
export function ImportSheet({ open, onClose, initialMemberId }: { open: boolean; onClose: () => void; initialMemberId: string }) {
  const { db, members, commit } = useStore()
  const { showToast, weekStart, setWeekStart } = useUi()
  const [text, setText] = useState('')
  const [memberId, setMemberId] = useState(initialMemberId)
  const file = useRef<HTMLInputElement>(null)
  // il foglio resta montato: a ogni apertura riparte dal membro attualmente selezionato
  useEffect(() => { if (open) setMemberId(initialMemberId) }, [open, initialMemberId])

  // dove va un file senza date. Di partenza la settimana guardata; il piano ricorrente solo se è quella di adesso
  const [chosen, setChosen] = useState<ImportTarget | null>(null)
  useEffect(() => { if (open) setChosen(null) }, [open, memberId])

  const target = members.find((m) => m.id === memberId) ?? members[0]
  const parsed = useMemo(() => (text.trim() ? parsePlanJson(text) : null), [text])
  const recurring = planSettings(db, target?.id ?? '').mode === 'recurring'
  const thisWeek = currentWeekStart()
  const dest: ImportTarget = chosen ?? (recurring && weekStart === thisWeek ? 'recurring' : weekStart)
  const weeks = [...new Set([weekStart, ...Array.from({ length: 9 }, (_, i) => shiftWeek(thisWeek, i))])].sort()
  const dates = parsed?.plan?.dated.map((d) => d.date) ?? []
  const preview = useMemo(() => (parsed?.ok && parsed.plan && target ? applyImport(db, target.id, parsed.plan, dest) : null), [parsed, db, target, dest])

  const reset = () => { setText(''); if (file.current) file.current.value = '' }
  const close = () => { reset(); onClose() }
  const doImport = () => {
    if (!parsed?.plan || !target) return
    commit((d) => applyImport(d, target.id, parsed.plan!, dest).db)
    // si va a vedere la settimana importata
    if (dates.length) setWeekStart(weekStartOf(dates[0]))
    else if (parsed.plan.hasDays && dest !== 'recurring') setWeekStart(dest)
    showToast(parsed.plan.hasDays ? t('Piano di {name} importato', { name: target.name }) : t('Varianti importate'))
    close()
  }

  return (
    <Sheet open={open} onClose={close} title={t('Importa piano JSON')}
      footer={<button className="sheet-action state" disabled={!parsed?.ok} onClick={doImport}>{parsed?.plan && !parsed.plan.hasDays ? t('Importa varianti') : t('Importa piano di {name}', { name: target?.name ?? '' })}</button>}>
      <label className="label !mt-2">{t('Importa per')}</label>
      <MemberPills members={members} value={target?.id ?? ''} onChange={setMemberId} />
      {dates.length === 0 && (
        <div className="mt-3" data-testid="import-week">
          <SelectField label={t('Settimana')} value={dest} onChange={(e) => setChosen(e.target.value)}>
            {recurring && <option value="recurring">{t('Tutte le settimane (piano ricorrente)')}</option>}
            {weeks.map((w) => <option key={w} value={w}>{w === thisWeek ? t('{week} (questa settimana)', { week: weekLabel(w) }) : w === shiftWeek(thisWeek, 1) ? t('{week} (settimana prossima)', { week: weekLabel(w) }) : weekLabel(w)}</option>)}
          </SelectField>
          <p className="mt-1 text-body-small text-on-surface-variant">{t('Se il file contiene delle date, valgono quelle.')}</p>
        </div>
      )}

      <div className="box mt-3">
        <p className="text-title-small">{t('Non sai da dove partire?')}</p>
        <p className="mt-0.5 text-body-small text-on-surface-variant">{t('Scarica il tracciato di esempio, compilalo (anche con un assistente AI) e poi caricalo qui sotto.')}</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button className="btn btn-tonal state" onClick={() => { downloadJson('meal-duo-esempio.json', planTemplate('example')); showToast(t('Tracciato di esempio scaricato')) }}><Download size={20} />{t('Tracciato di esempio')}</button>
          <button className="btn btn-tonal state" onClick={() => { downloadJson('meal-duo-tracciato-vuoto.json', planTemplate('empty')); showToast(t('Tracciato vuoto scaricato')) }}><Download size={20} />{t('Tracciato vuoto')}</button>
        </div>
        <button type="button" className="btn btn-tonal state mt-2 w-full" onClick={async () => showToast((await copyText(aiPlanPrompt(target?.name))) ? t('Prompt AI copiato negli appunti') : t('Copia non riuscita'))}><ContentCopy size={20} />{t('Copia prompt per AI')}</button>
      </div>

      <div className="mt-4" />
      <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label={t('Carica file JSON')}
        onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await readFileText(f)) }} />
      <button className="btn btn-tonal state mb-2 w-full" onClick={() => file.current?.click()}><UploadFile size={20} />{t('Scegli file .json')}</button>
      <TextArea label={t('Testo JSON')} inputClassName="min-h-32 font-mono !text-body-small" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('{"format":"meal-duo-plan","days":[…]}')} spellCheck={false} aria-label={t('JSON del piano')} />

      {parsed && !parsed.ok && (
        <div className="note-error mt-3" role="alert">
          <p className="font-medium">{tp(parsed.errors.length, '{n} errore nel file', '{n} errori nel file', { n: parsed.errors.length })}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">{parsed.errors.slice(0, 8).map((e) => <li key={e}>{e}</li>)}</ul>
          {parsed.errors.length > 8 && <p className="mt-1">{t('…e altri {n}', { n: parsed.errors.length - 8 })}</p>}
        </div>
      )}
      {parsed?.ok && preview && (
        <div className="box mt-3 space-y-2 text-body-medium">
          <p className="font-medium">{parsed.plan?.hasDays ? tp(preview.report.items, 'Anteprima: {n} alimento', 'Anteprima: {n} alimenti', { n: preview.report.items }) : t('Anteprima: solo varianti')}</p>
          {parsed.plan && parsed.plan.variants.length > 0 && (
            <div><p className="text-label-medium text-on-surface-variant">{tp(parsed.plan.variants.length, 'Variante ({n})', 'Varianti ({n})', { n: parsed.plan.variants.length })}</p>
              <ul className="mt-1 space-y-0.5 text-body-small">{parsed.plan.variants.slice(0, 8).map((v) => <li key={`${v.from.name}|${v.to.name}`}>{v.from.quantity} {v.from.unit} {v.from.name} = {v.to.quantity} {v.to.unit} {v.to.name}</li>)}</ul>
              {preview.report.variantsSkipped.length > 0 && <p className="mt-1 text-body-small text-error">{t('Non applicabili (unità del catalogo non confrontabile): {list}', { list: preview.report.variantsSkipped.join(', ') })}</p>}
              <p className="mt-1 text-body-small text-on-surface-variant">{t('Le varianti sono del catalogo condiviso: valgono per tutta la famiglia.')}</p></div>
          )}
          {preview.report.matched.length > 0 && (
            <div><p className="text-label-medium text-on-surface-variant">{t('Associati al catalogo')}</p>
              <ul className="mt-1 space-y-0.5 text-body-small">{preview.report.matched.slice(0, 8).map((m) => <li key={m.from}>«{m.from}» → <span className="font-medium">{m.to}</span></li>)}</ul></div>
          )}
          {preview.report.created.length > 0 && (
            <div><p className="text-label-medium text-on-surface-variant">{t('Nuovi nel catalogo ({n})', { n: preview.report.created.length })}</p>
              <p className="mt-1 text-body-small">{preview.report.created.slice(0, 12).join(', ')}{preview.report.created.length > 12 ? '…' : ''}</p></div>
          )}
          {parsed.warnings.map((w) => <p key={w} className="text-body-small text-on-surface-variant">⚠ {w}</p>)}
          {!parsed.plan?.hasDays ? <p className="text-body-small text-on-surface-variant">{t('Il piano di {name} non verrà toccato.', { name: target?.name ?? '' })}</p>
            : dates.length > 0 ? (
              <div data-testid="import-dates"><p className="text-body-small text-on-surface-variant">{tb('Per {name} verranno <b>sostituiti</b> solo questi giorni, il resto non cambia:', { name: target?.name ?? '' })}</p>
                <ul className="mt-1 space-y-0.5 text-body-small">{byWeek(dates).map(([w, d]) => <li key={w}><span className="font-medium">{weekLabel(w)}</span>: {d.join(', ')}</li>)}</ul></div>
            ) : <p className="text-body-small text-on-surface-variant">{dest === 'recurring'
              ? tb('Il piano ricorrente di {name} verrà <b>sostituito</b>.', { name: target?.name ?? '' })
              : tb('Il piano di {name} per la settimana {week} verrà <b>sostituito</b>. Le altre settimane non cambiano.', { name: target?.name ?? '', week: weekLabel(dest) })}</p>}
        </div>
      )}
    </Sheet>
  )
}
