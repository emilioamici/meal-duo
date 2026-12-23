import { useEffect, useState } from 'react'
import { Check, ContentCopy, Crown, FolderOpen, Mail, PersonAdd, PersonRemove } from './icons'
import { Avatar, ConfirmButton, ErrorNote, SelectField, TextField } from './ui'
import { MemberSheet } from './MemberSheet'
import { useStore } from '../state/store'
import { engine } from '../sync/engine'
import { pickerConfigured } from '../sync/picker'
import { bridgeAvailable } from '../sync/bridge'
import { addMember, MEMBER_COLORS, removeMember, renameHouse, updateMember } from '../services/dbOps'
import type { Member } from '../types'
import { useUpdateBusy } from '../lib/updateGuard'
import { tb } from '../i18n/rich'
import { t } from '../i18n'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())

/** Campo che salva solo quando si esce (niente scritture a ogni tasto). */
function CommitInput({ value, onCommit, label, className, ...rest }: { value: string; label?: string; onCommit: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  const common = { ...rest, value: v, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV(e.target.value), onBlur: () => { if (v.trim() && v !== value) onCommit(v) }, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() } }
  return label ? <TextField label={label} {...common} /> : <input className={className} {...common} />
}

/** Rimozione di un membro, con conferma. */
function RemoveButton({ name, busy, onConfirm }: { name: string; busy: boolean; onConfirm: () => void }) {
  return <ConfirmButton className="icon-btn" disabled={busy} aria-label={t('Rimuovi {name}', { name })} label={<PersonRemove />} title={t('Rimuovere {name}?', { name })} text={t('Non farà più parte della famiglia.')} onConfirm={onConfirm} />
}

/**
 * Famiglia (come in MoneyDuo): nome, membri con ruolo, un solo «Invita un membro» (Drive concede l'accesso al database e manda
 * l'email: non servono ID né altri passaggi per chi inviti) e posizione del database.
 */
export function FamilyCard() {
  const { db, members, commit, sync, me } = useStore()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [target, setTarget] = useState('new') // 'new' = nuovo membro, altrimenti id di un membro esistente senza account
  const [busy, setBusy] = useState(false)
  useUpdateBusy(busy)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [folder, setFolder] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [bridge, setBridge] = useState(false)
  const [editing, setEditing] = useState<Member | null>(null)
  const linked = !!sync.fileId
  /** entrato dall'invito (ponte del Worker): non ha accesso diretto al file e non gestisce inviti né cartella */
  const viaBridge = linked && sync.bridged
  const owner = sync.ownerEmail?.toLowerCase() ?? ''
  const canManage = !linked || sync.canShare // in locale si gestisce da soli; con Drive solo il capofamiglia
  const unclaimed = members.filter((m) => !m.email && m.id !== me?.id)

  useEffect(() => { void bridgeAvailable().then(setBridge) }, [])
  useEffect(() => { if (sync.signedIn && sync.fileId && !sync.bridged) engine.currentFolder().then((f) => setFolder(f?.name ?? null)).catch(() => undefined) }, [sync.signedIn, sync.fileId, sync.bridged])

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(''); setInfo('')
    try { await fn() } catch (e) { setErr(msg(e)) } finally { setBusy(false) }
  }

  const color = () => MEMBER_COLORS[members.length % MEMBER_COLORS.length]

  const invite = () => guard(async () => {
    const mail = email.trim()
    if (members.some((m) => m.email?.toLowerCase() === mail.toLowerCase())) throw new Error(t('Questa persona è già nella famiglia. Se non ha ancora accesso al database, usa «Reinvia invito» accanto al suo nome.'))
    await engine.invite(mail, db.houseName)
    const claimed = target !== 'new' ? members.find((m) => m.id === target && !m.email) : undefined
    // l'invito si collega a un membro già presente (es. dopo un import) invece di crearne uno duplicato
    commit((d) => (claimed ? updateMember(d, claimed.id, { email: mail }) : addMember(d, name.trim() || mail.split('@')[0], color(), mail).db))
    void engine.syncNow() // il membro deve essere su Drive prima che l'invitato acceda
    setInfo(t('Invito inviato a {mail}. Deve accedere all\'app con quell\'account Google.', { mail }))
    setEmail(''); setName(''); setTarget('new')
  })

  /** Senza Drive collegato si aggiunge solo il membro (nome, email facoltativa). */
  const addLocal = () => {
    setErr(''); setInfo('')
    const mail = email.trim()
    if (mail && !validEmail(mail)) return setErr(t('Email non valida.'))
    commit((d) => addMember(d, name.trim(), color(), mail || undefined).db)
    setEmail(''); setName('')
  }

  /** Per chi ha l'email ma non è ancora entrato: concede (di nuovo) l'accesso al file su Drive. */
  const resend = (mail: string) => guard(async () => {
    await engine.invite(mail, db.houseName)
    setInfo(t('Invito inviato a {mail}. Deve accedere all\'app con quell\'account Google.', { mail }))
  })

  const remove = (m: Member) => guard(async () => {
    if (m.email && sync.canShare) { try { await engine.revoke(m.email) } catch (e) { setErr(msg(e)) } } // revoca anche l'accesso al file su Drive
    commit((d) => removeMember(d, m.id))
  })

  return (
    <div>
      <CommitInput label={t('Nome della famiglia')} value={db.houseName} readOnly={!canManage} onCommit={(v) => commit((d) => renameHouse(d, v))} />

      <p className="label">{t('Membri')}</p>
      <ul className="mb-4 divide-y divide-outline-variant">
        {members.map((m) => {
          const isOwner = !!m.email && m.email.toLowerCase() === owner
          const isMe = m.id === me?.id
          return (
            <li key={m.id} className="flex items-center gap-3 py-2.5">
              <button className="state shrink-0 rounded-full text-on-surface" aria-label={t('Modifica {name}', { name: m.name })} onClick={() => setEditing(m)}><Avatar member={m} size={40} /></button>
              <div className="min-w-0 flex-1">
                <CommitInput className="w-full truncate rounded-xs bg-transparent text-body-large" value={m.name} aria-label={t('Nome di {name}', { name: m.name })}
                  readOnly={!canManage && !isMe} onCommit={(v) => commit((d) => updateMember(d, m.id, { name: v.trim() }))} />
                <p className="flex flex-wrap items-center gap-x-2 text-body-small text-on-surface-variant">
                  <span className="truncate">{m.email ?? t('account non associato')}</span>
                  {isOwner && <span className="flex items-center gap-0.5 font-medium text-on-surface"><Crown size={12} className="text-primary" />{t('Capofamiglia')}</span>}
                  {isMe && <span className="font-medium text-primary">{t('Tu')}</span>}
                  {linked && !m.joinedAt && m.email && !isMe && <span className="rounded-full bg-tertiary-container px-2 font-medium text-on-tertiary-container">{t('Invitato')}</span>}
                </p>
              </div>
              {linked && canManage && !isOwner && !isMe && m.email && !m.joinedAt && (
                <button className="btn btn-tonal state" disabled={busy} onClick={() => void resend(m.email!)}>{t('Reinvia invito')}</button>
              )}
              {canManage && !isOwner && !isMe && members.length > 1 && <RemoveButton name={m.name} busy={busy} onConfirm={() => void remove(m)} />}
            </li>
          )
        })}
      </ul>

      {viaBridge ? (
        <p className="note">{t('Sei entrato dall’invito: gli inviti ai nuovi membri li fa chi ha creato la famiglia.')}</p>
      ) : canManage ? (
        <div className="box space-y-3">
          <p className="flex items-center gap-2 text-title-small">{linked ? <Mail size={20} className="text-primary" /> : <PersonAdd size={20} className="text-primary" />}{linked ? t('Invita un membro') : t('Aggiungi membro')}</p>
          <TextField type="email" label={linked ? t('Email Google della persona') : t('Email Google (facoltativa)')} aria-label={t('Email Google')} autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
          {linked && unclaimed.length > 0 && (
            <SelectField label={t('Associa a')} value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="new">{t('Nuovo membro')}</option>
              {unclaimed.map((m) => <option key={m.id} value={m.id}>{t('È {name} (membro senza account)', { name: m.name })}</option>)}
            </SelectField>
          )}
          {target === 'new' && <TextField label={linked ? t('Nome (opzionale)') : t('Nome')} aria-label={t('Nome')} value={name} onChange={(e) => setName(e.target.value)} />}
          {linked
            ? <button className="btn btn-filled state w-full" disabled={busy || !validEmail(email)} onClick={() => void invite()}>{t('Invia invito')}</button>
            : <button className="btn btn-filled state w-full" disabled={!name.trim()} onClick={addLocal}><PersonAdd size={20} />{t('Aggiungi membro')}</button>}
          {linked && <p className="text-body-small text-on-surface-variant">{tb('L\'invito dà accesso in modifica al database su Drive. Se l\'app Google è in modalità <b>Testing</b>, aggiungi la stessa email anche tra gli <b>utenti di prova</b> in Google Cloud Console, altrimenti la persona non potrà accedere.')}</p>}
          {linked && bridge && !sync.persistent && <p className="note-info">{t('Per far entrare gli invitati senza il selettore di Google attiva l’accesso persistente (Sincronizzazione e account).')}</p>}
          {linked && !bridge && pickerConfigured() && <p className="text-body-small text-on-surface-variant">{t('Al primo accesso la persona conferma il file con un tocco («Scegli il file e unisciti»): è un limite di Google per i permessi ristretti, non servono ID.')}</p>}
        </div>
      ) : (
        <p className="note">{t('Solo il capofamiglia ({owner}) può invitare o rimuovere membri.', { owner: sync.ownerEmail ?? t('proprietario del file') })}</p>
      )}
      {linked && sync.fileId && !viaBridge && (
        <div className="box mt-3">
          <div className="flex items-center gap-2">
            <TextField readOnly label={t('ID famiglia')} className="flex-1" inputClassName="font-mono !text-body-medium" value={sync.fileId} aria-label={t('ID famiglia')} onFocus={(e) => e.currentTarget.select()} />
            <button className="icon-btn state" aria-label={t('Copia ID')} onClick={() => { void navigator.clipboard?.writeText(sync.fileId!); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>{copied ? <Check size={20} /> : <ContentCopy size={20} />}</button>
          </div>
          <p className="mt-1.5 px-1 text-body-small text-on-surface-variant">{sync.bridgeRegAt
            ? t('Il codice basta: chi lo riceve (o apre il link d’invito) entra da solo, senza che tu inserisca la sua email. È un segreto condiviso: chi lo conosce può entrare, e togliere una persona da Drive non basta se ha ancora il codice.')
            : t('Il codice da solo non basta finché la famiglia non è collegata al server (servono l’accesso persistente e il Worker aggiornato): per ora invita le persone con la loro email, poi daranno il codice o apriranno il link.')}</p>
        </div>
      )}
      {err && <ErrorNote className="mt-3">{err}</ErrorNote>}
      {info && <p role="status" className="note-success mt-3">{info}</p>}

      {linked && !viaBridge && (
        <div className="mt-4 flex items-center gap-3 border-t border-outline-variant pt-3 text-body-medium">
          <FolderOpen size={20} className="shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t('Posizione del database')}</p>
            <p className="truncate text-body-small text-on-surface-variant">{sync.fileName}{folder ? ` · ${folder}` : ''}</p>
          </div>
          {sync.canShare && pickerConfigured() && (
            <button className="btn btn-tonal state" disabled={busy}
              onClick={() => void guard(async () => { const f = await engine.pickFolder(); if (f) { await engine.moveTo(f.id); setFolder(f.name); setInfo(t('Database spostato in «{name}».', { name: f.name })) } })}>{t('Sposta…')}</button>
          )}
        </div>
      )}
      <MemberSheet open={!!editing} member={editing ?? undefined} onClose={() => setEditing(null)} />
    </div>
  )
}
