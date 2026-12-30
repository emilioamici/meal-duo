import { HttpError, authenticate, readJson, validFileId, type Env } from './index'
import { WRITE_ROLES, getMeta, houseToken, loadHouse, permissionsOf, readDb, writeDb } from './bridge'
import { bearerOf } from './identity'
import { b64u } from './webpush'

/**
 * Widget dell'iPhone: gli integratori di oggi, da spuntare dalla schermata Home.
 *  - COLLEGAMENTO: il widget chiede un token casuale (`/widget/new`, che non scrive nulla) e mostra un codice di 8 caratteri ricavato
 *    dall'impronta del token. La persona scrive il codice nell'app (accesso Google): da quel momento il token vale per il suo account.
 *    Il token non passa mai dall'app né dalla chat, e sul server ne resta solo l'hash. Un codice inserito e non usato scade dopo un'ora.
 *  - PERMESSI: il token legge gli integratori della persona (oggi, domani e quante dosi prese nelle ultime due settimane) e segna le dosi del giorno, nient'altro. A ogni chiamata si riverifica,
 *    con l'accesso di chi ha creato la famiglia, che l'account sia ancora tra le condivisioni del file (e, per segnare, che possa scriverlo).
 */

const MAX_WIDGETS = 5
const CLAIM_TTL = 3600
const WRITE_TRIES = 4
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 32 simboli, senza I, O, 0, 1

interface Who { fileId: string; email: string }
interface Owned { tokens: string[]; code?: string }
const tokenKey = (hash: string) => `wt:${hash}`
const claimKey = (code: string) => `wc:${code}`
const ownedKey = (w: Who) => `wu:${w.fileId}:${w.email}`

const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
const codeOf = (d: Uint8Array): string => Array.from(d.slice(0, 8), (b) => ALPHABET[b & 31]).join('')
const parse = <T>(raw: string | null): T | null => { try { return raw ? (JSON.parse(raw) as T) : null } catch { return null } }

const loadOwned = async (env: Env, w: Who): Promise<Owned> => {
  const o = parse<Owned>(await env.SUBS.get(ownedKey(w)))
  return o && Array.isArray(o.tokens) ? o : { tokens: [] }
}
const saveOwned = (env: Env, w: Who, o: Owned) => (o.tokens.length || o.code ? env.SUBS.put(ownedKey(w), JSON.stringify(o)) : env.SUBS.delete(ownedKey(w)))

async function dropAll(env: Env, w: Who): Promise<void> {
  const o = await loadOwned(env, w)
  for (const h of o.tokens) await env.SUBS.delete(tokenKey(h))
  if (o.code) await env.SUBS.delete(claimKey(o.code))
  await env.SUBS.delete(ownedKey(w))
}

/* ---------------- dall'app (accesso Google) ---------------- */

async function userOf(env: Env, req: Request): Promise<{ who: Who; body: Record<string, unknown> }> {
  const body = await readJson(req)
  if (!validFileId(body.fileId)) throw new HttpError(400, 'File non valido')
  return { who: { fileId: body.fileId, email: await authenticate(env, req, body.fileId) }, body }
}

/** POST /widget/status {fileId} → quanti widget sono collegati e se la famiglia è collegata al ponte (senza, il widget non può leggere nulla). */
export async function widgetStatus(env: Env, req: Request): Promise<unknown> {
  const { who } = await userOf(env, req)
  return { ok: true, widgets: (await loadOwned(env, who)).tokens.length, house: !!(await loadHouse(env, who.fileId)) }
}

/** POST /widget/claim {fileId, code}: il widget che mostra quel codice potrà leggere e segnare gli integratori di chi chiama. */
export async function widgetClaim(env: Env, req: Request): Promise<unknown> {
  const { who, body } = await userOf(env, req)
  const code = typeof body.code === 'string' ? body.code.toUpperCase().replace(/[\s-]/g, '') : ''
  if (code.length !== 8 || [...code].some((c) => !ALPHABET.includes(c))) throw new HttpError(400, 'Codice non valido: sono 8 caratteri, quelli mostrati dal widget.')
  if (!(await loadHouse(env, who.fileId))) throw new HttpError(409, 'La famiglia non è collegata al server: chi l’ha creata deve riaprire l’app.')
  const owned = await loadOwned(env, who)
  if (owned.code && owned.code !== code) await env.SUBS.delete(claimKey(owned.code))
  await env.SUBS.put(claimKey(code), JSON.stringify(who), { expirationTtl: CLAIM_TTL })
  await saveOwned(env, who, { ...owned, code })
  return { ok: true }
}

/** POST /widget/revoke {fileId}: tutti i widget di chi chiama smettono di funzionare. */
export async function widgetRevoke(env: Env, req: Request): Promise<unknown> {
  await dropAll(env, (await userOf(env, req)).who)
  return { ok: true }
}

/* ---------------- dal widget (token personale) ---------------- */

/** GET /widget/new → {token, code}. Non salva nulla: il token non vale niente finché qualcuno non inserisce il codice nell'app. */
export async function widgetNew(_env?: Env, _req?: Request): Promise<unknown> {
  const token = b64u.enc(crypto.getRandomValues(new Uint8Array(24)))
  return { ok: true, token, code: codeOf(await digest(token)) }
}

async function ownerOf(env: Env, token: string): Promise<Who | null> {
  if (!/^[\w-]{30,60}$/.test(token)) return null
  const d = await digest(token)
  const hash = b64u.enc(d)
  const known = parse<Who>(await env.SUBS.get(tokenKey(hash)))
  if (known) return known
  const code = codeOf(d)
  const who = parse<Who>(await env.SUBS.get(claimKey(code)))
  if (!who) return null
  // primo uso dopo l'inserimento del codice: da qui conta l'hash intero non più il codice
  const owned = await loadOwned(env, who)
  const tokens = [hash, ...owned.tokens.filter((h) => h !== hash)]
  for (const h of tokens.splice(MAX_WIDGETS)) await env.SUBS.delete(tokenKey(h))
  await env.SUBS.put(tokenKey(hash), JSON.stringify(who))
  // `wc:` si lascia scadere (o lo toglie /widget/revoke): KV impiega fino a un minuto a mostrare `wt:` ovunque, e nel frattempo vale lui
  await saveOwned(env, who, { ...owned, tokens })
  return who
}

export interface WidgetDose { id: string; slot: string; name: string; dose: string; time: string | null; taken: boolean }

const DAY = 86_400_000
/** La data la dice il widget (è quella dell'iPhone): si accettano solo ieri, oggi e domani in UTC, cioè «oggi» in qualunque fuso. */
function dateOf(v: unknown): string {
  const at = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(`${v}T12:00:00Z`) : NaN
  if (!Number.isFinite(at) || new Date(at).toISOString().slice(0, 10) !== v || Math.abs(at - Date.now()) > 1.6 * DAY) throw new HttpError(400, 'Data non valida')
  return v as string
}

const memberOf = (db: any, email: string): any =>
  Array.isArray(db.members) ? db.members.find((m: any) => !m.deleted && typeof m.email === 'string' && m.email.toLowerCase() === email) : undefined

/** Le dosi previste in una data: stesse regole di `dosesOn` nell'app (src/services/supplements.ts), lo verifica un test. */
export function dosesFor(db: any, memberId: string, date: string): WidgetDose[] {
  const dow = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7
  const out: WidgetDose[] = []
  for (const s of Object.values(db.supplements ?? {}) as any[]) {
    if (s.deleted || s.memberId !== memberId || s.paused || date < s.since || (s.days?.length && !s.days.includes(dow))) continue
    const times: (string | null)[] = s.times?.length ? s.times : [null]
    times.forEach((time, i) => {
      const log = db.supplementLogs?.[`${s.id}|${date}|${i}`]
      out.push({ id: s.id, slot: String(i), name: String(s.name).slice(0, 80), dose: String(s.dose ?? '').slice(0, 60), time, taken: !!log && !!log.taken && !log.deleted })
    })
  }
  return out.sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99') || a.name.localeCompare(b.name))
}

const HISTORY_DAYS = 14
const shift = (date: string, n: number): string => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10)

/** Quello che il widget disegna: le dosi del giorno, quelle di domani (a mezzanotte cambia da solo) e quante se ne sono prese negli ultimi giorni. */
function pictureOf(db: any, memberId: string, date: string): Reply {
  const history = Array.from({ length: HISTORY_DAYS }, (_, i) => {
    const doses = dosesFor(db, memberId, shift(date, i - HISTORY_DAYS + 1))
    return { due: doses.length, taken: doses.filter((d) => d.taken).length }
  })
  const next = shift(date, 1)
  return { ok: true, connected: true, date, doses: dosesFor(db, memberId, date), next: { date: next, doses: dosesFor(db, memberId, next) }, history }
}

type Reply = Record<string, unknown>
const NOT_CONNECTED: Reply = { ok: true, connected: false }
/** Collegato, ma per ora non c'è nulla da leggere: `house` = la famiglia non è più collegata al server, `member` = nessun membro con quell'email. */
const blocked = (reason: 'house' | 'member'): Reply => ({ ok: true, connected: true, reason, doses: [] })

/** Apre il database per conto del widget, oppure dice perché non si può (sempre 200: iOS rifiuta un widget la cui lettura risponde 4xx). */
async function open(env: Env, req: Request, write: boolean): Promise<{ who: Who; token: string } | { reply: Reply }> {
  const who = await ownerOf(env, bearerOf(req))
  if (!who) return { reply: NOT_CONNECTED }
  const house = await loadHouse(env, who.fileId)
  if (!house) return { reply: blocked('house') }
  let token: string
  try { token = await houseToken(env, who.fileId, house) } catch (e) {
    if (e instanceof HttpError && e.status === 410) return { reply: blocked('house') }
    throw e
  }
  const perm = (await permissionsOf(env, token, who.fileId)).find((p) => p.emailAddress?.toLowerCase() === who.email)
  if (!perm) { await dropAll(env, who); return { reply: NOT_CONNECTED } } // tolto dalla famiglia
  if (write && !WRITE_ROLES.has(perm.role)) throw new HttpError(403, 'Hai solo accesso in lettura al database: serve il ruolo Editor.')
  return { who, token }
}

/** GET /widget/today?date=AAAA-MM-GG → {connected, date, doses, next, history} */
export async function widgetToday(env: Env, req: Request): Promise<Reply> {
  const date = dateOf(new URL(req.url).searchParams.get('date'))
  const o = await open(env, req, false)
  if ('reply' in o) return o.reply
  const db = await readDb(env, o.token, o.who.fileId)
  const me = memberOf(db, o.who.email)
  return me ? pictureOf(db, me.id, date) : blocked('member')
}

/**
 * POST /widget/take {date, id, slot, taken} → come /widget/today, dopo aver segnato (o annullato) la dose.
 * Scrive lo stesso record dell'app (`setDoseTaken`). Se nel frattempo il file è cambiato si rilegge e si riprova: non si sovrascrive nulla.
 */
export async function widgetTake(env: Env, req: Request): Promise<Reply> {
  const body = await readJson(req)
  const date = dateOf(body.date)
  if (typeof body.id !== 'string' || typeof body.slot !== 'string' || typeof body.taken !== 'boolean') throw new HttpError(400, 'Richiesta non valida')
  const o = await open(env, req, true)
  if ('reply' in o) return o.reply
  const { who, token } = o
  for (let i = 0; i < WRITE_TRIES; i++) {
    const { version } = await getMeta(env, token, who.fileId) // prima la versione: una scrittura durante la lettura farà scattare il conflitto
    const db = await readDb(env, token, who.fileId)
    const me = memberOf(db, who.email)
    if (!me) return blocked('member')
    const dose = dosesFor(db, me.id, date).find((d) => d.id === body.id && d.slot === body.slot)
    // già così, o tolta dall'elenco da un altro dispositivo: si risponde con lo stato vero
    if (!dose || dose.taken === body.taken) return pictureOf(db, me.id, date)
    const at = new Date().toISOString()
    const key = `${dose.id}|${date}|${dose.slot}`
    const prev = db.supplementLogs?.[key]
    db.supplementLogs = {
      ...db.supplementLogs,
      [key]: { key, supplementId: dose.id, memberId: me.id, date, slot: dose.slot, takenAt: body.taken ? at : prev?.takenAt ?? at, taken: body.taken, updatedAt: at, by: me.id },
    }
    db.lastUpdated = at
    if ((await getMeta(env, token, who.fileId)).version !== version) continue
    await writeDb(env, token, who.fileId, db)
    return pictureOf(db, me.id, date)
  }
  throw new HttpError(503, 'Il database sta cambiando: riprova.')
}
