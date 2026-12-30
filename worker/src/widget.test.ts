import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import worker, { type Env, type KV } from './index'
import { seal } from './auth'
import { clearAuthCache } from './identity'
import { dosesFor } from './widget'
import { dosesOn } from '../../src/services/supplements'
import type { AppDatabase } from '../../src/types'

const ORIGIN = 'https://utente.github.io'
const FILE = 'file_id_1234567890'
const TODAY = '2026-12-30' // mercoledì
class MemKV implements KV {
  data = new Map<string, string>()
  async get(k: string) { return this.data.get(k) ?? null }
  async put(k: string, v: string) { this.data.set(k, v) }
  async delete(k: string) { this.data.delete(k) }
  async list(o: { prefix: string }) { return { keys: [...this.data.keys()].filter((k) => k.startsWith(o.prefix)).map((name) => ({ name })) } }
}
const supp = (id: string, memberId: string, name: string, o: Record<string, unknown> = {}) => ({ id, memberId, name, times: ['08:00'], days: [], remind: false, since: '2026-12-01', updatedAt: 'x', ...o })
const DB = () => ({
  schema: 'meal-duo-db', members: [{ id: 'm1', name: 'Anna', email: 'Anna@example.com' }, { id: 'm2', name: 'Bruno', email: 'bruno@example.com' }], foodCatalog: [], plans: {}, shopping: {}, lastUpdated: 'x',
  supplements: {
    a: supp('a', 'm1', 'Vitamina D', { dose: '1 compressa' }), b: supp('b', 'm1', 'Magnesio', { times: ['08:00', '21:30'] }), c: supp('c', 'm1', 'Creatina', { times: [] }),
    d: supp('d', 'm1', 'Solo lunedì', { days: [0] }), e: supp('e', 'm1', 'In pausa', { paused: true }), f: supp('f', 'm1', 'Cancellato', { deleted: true }), g: supp('g', 'm1', 'Dal 2027', { since: '2027-01-01' }), z: supp('z', 'm2', 'Di Bruno'),
  } as Record<string, any>,
  supplementLogs: { 'b|2026-12-30|1': { key: 'b|2026-12-30|1', supplementId: 'b', memberId: 'm1', date: TODAY, slot: '1', takenAt: 't', taken: true, updatedAt: 'x' } } as Record<string, any>,
})

let env: Env, kv: MemKV, db: ReturnType<typeof DB>, version: number, perms: { emailAddress: string; role: string }[], onRead: (() => void) | null, writes: number, googleDown: boolean, revokedGrant: boolean

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z'), toFake: ['Date'] })
  clearAuthCache()
  kv = new MemKV(); db = DB(); version = 1; onRead = null; writes = 0; googleDown = false; revokedGrant = false
  perms = [{ emailAddress: 'anna@example.com', role: 'owner' }, { emailAddress: 'bruno@example.com', role: 'writer' }]
  env = { SUBS: kv, ALLOWED_ORIGINS: ORIGIN, GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec', SESSION_KEY: Buffer.from(new Uint8Array(32).fill(7)).toString('base64url') } as unknown as Env
  kv.data.set(`house:${FILE}`, await seal(env, { rt: 'rt1', email: 'anna@example.com' }))
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const u = new URL(input)
    const bearer = new Headers(init?.headers).get('Authorization')?.slice(7) ?? ''
    const ok = (o: unknown) => new Response(JSON.stringify(o))
    if (u.pathname === '/token') return revokedGrant ? new Response('{"error":"invalid_grant"}', { status: 400 }) : ok({ access_token: 'tok-house' })
    if (u.pathname === '/tokeninfo') return ok({ aud: 'cid', scope: 'https://www.googleapis.com/auth/drive.file', expires_in: '3000' })
    if (u.pathname.endsWith('/about')) return ok({ user: { emailAddress: `${bearer.slice(4)}@example.com` } })
    if (googleDown) return new Response('{}', { status: 500 })
    if (u.pathname.endsWith('/permissions')) return ok({ permissions: perms })
    if (init?.method === 'PATCH') { db = JSON.parse(String(init.body)); version++; writes++; return ok({ version: String(version) }) }
    if (u.searchParams.get('alt') === 'media') { const now = JSON.stringify(db); onRead?.(); return new Response(now) }
    return bearer === 'tok-house' || bearer === 'tok-anna' ? ok({ id: FILE, version: String(version) }) : new Response('{}', { status: 404 })
  }))
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

const json = async (r: Response | Promise<Response>) => (await (await r).json()) as any
const app = (path: string, body: object, who = 'anna', origin: string | null = ORIGIN) =>
  worker.fetch(new Request('https://w.example' + path, { method: 'POST', headers: { ...(origin ? { Origin: origin } : {}), Authorization: `Bearer tok-${who}` }, body: JSON.stringify({ fileId: FILE, ...body }) }), env)
const today = (token: string, date = TODAY) => worker.fetch(new Request(`https://w.example/widget/today?date=${date}`, { headers: { Authorization: `Bearer ${token}` } }), env)
const take = (token: string, id: string, slot = '0', taken: unknown = true, date = TODAY) =>
  worker.fetch(new Request('https://w.example/widget/take', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ date, id, slot, taken }) }), env)
const fresh = () => json(worker.fetch(new Request('https://w.example/widget/new'), env)) as Promise<{ token: string; code: string }>
const connect = async (who = 'anna') => { const n = await fresh(); expect((await app('/widget/claim', { code: n.code }, who)).status).toBe(200); return n.token }

describe('collegamento del widget', () => {
  it('un token nuovo non vale nulla e non scrive nulla finché il codice non viene inserito nell\'app', async () => {
    const before = kv.data.size
    const n = await fresh()
    expect(n.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/); expect(kv.data.size).toBe(before)
    expect(await json(today(n.token))).toEqual({ ok: true, connected: false })
    await app('/widget/claim', { code: `${n.code.slice(0, 4)}-${n.code.slice(4)}`.toLowerCase() })
    expect((await json(today(n.token))).connected).toBe(true)
    expect((await json(app('/widget/status', {}))).widgets).toBe(1)
    expect([...kv.data].flat().some((x) => x.includes(n.token))).toBe(false) // sul server resta solo l'hash
    kv.data.delete(`wc:${n.code}`) // scaduto: da qui vale solo l'hash intero
    expect((await json(today(n.token))).connected).toBe(true)
  })
  it('il codice lo inserisce solo chi ha accesso al file, dall\'app; codici sbagliati rifiutati', async () => {
    const { code } = await fresh()
    expect((await app('/widget/claim', { code }, 'eve')).status).toBe(403)
    expect((await app('/widget/claim', { code }, 'anna', 'https://evil.test')).status).toBe(403)
    expect((await app('/widget/claim', { code }, 'anna', null)).status).toBe(403)
    for (const bad of ['', 'ABC', 'ABCD-EFG0', 'ABCDEFGHJ', 5]) expect((await app('/widget/claim', { code: bad })).status).toBe(400)
  })
  it('scollegare ferma tutti i widget, anche un codice inserito e non ancora usato; al massimo 5', async () => {
    const a = await connect(); await today(a)
    const b = await connect()
    await app('/widget/revoke', {})
    expect((await json(today(a))).connected).toBe(false); expect((await json(today(b))).connected).toBe(false)
    const all: string[] = []
    for (let i = 0; i < 6; i++) { const t = await connect(); await today(t); all.push(t) }
    expect((await json(app('/widget/status', {}))).widgets).toBe(5)
    expect((await json(today(all[0]))).connected).toBe(false); expect((await json(today(all[5]))).connected).toBe(true)
  })
  it('chi viene tolto dalla famiglia perde il widget', async () => {
    const t = await connect('bruno')
    expect((await json(today(t))).doses.map((d: any) => d.name)).toEqual(['Di Bruno'])
    perms = perms.slice(0, 1)
    expect(await json(today(t))).toEqual({ ok: true, connected: false })
    expect([...kv.data.keys()].filter((k) => k.startsWith('w'))).toEqual([])
  })
  it('senza ponte il server non offre il widget', async () => {
    env.SESSION_KEY = undefined
    expect((await json(worker.fetch(new Request('https://w.example/health'), env))).widget).toBe(false)
    expect((await worker.fetch(new Request('https://w.example/widget/today'), env)).status).toBe(404)
  })
})

describe('integratori di oggi', () => {
  it('sono gli stessi della scheda Oggi, per ogni giorno e membro', () => {
    for (const m of ['m1', 'm2']) for (const date of ['2026-11-30', '2026-12-28', TODAY, '2027-01-04']) {
      const mine = dosesOn(db as unknown as AppDatabase, m, date).map((d) => ({ id: d.supplement.id, slot: d.slot, name: d.supplement.name, dose: d.supplement.dose ?? '', time: d.time, taken: d.taken }))
      expect(dosesFor(db, m, date)).toEqual(mine)
    }
  })
  it('risponde solo con le dosi di chi ha collegato il widget', async () => {
    const r = await json(today(await connect()))
    expect(r.doses.map((d: any) => [d.name, d.time, d.taken])).toEqual([['Magnesio', '08:00', false], ['Vitamina D', '08:00', false], ['Magnesio', '21:30', true], ['Creatina', null, false]])
    expect(r.next.date).toBe('2026-12-31'); expect(r.next.doses.every((d: any) => !d.taken)).toBe(true); expect(r.next.doses).toHaveLength(4)
    expect(r.history).toHaveLength(14); expect(r.history[13]).toEqual({ due: 4, taken: 1 })
    expect(JSON.stringify(r)).not.toMatch(/Bruno|example\.com/)
  })
  it('date lontane o malformate: 400; Google giù: 502; famiglia scollegata: lo dice senza errore', async () => {
    const t = await connect(); await today(t)
    for (const d of ['2026-12-20', '2026-13-01', 'oggi', '']) expect((await today(t, d)).status).toBe(400)
    expect((await today(t, '2026-12-31')).status).toBe(200) // Auckland è già a domani
    googleDown = true; expect((await today(t)).status).toBe(502); googleDown = false
    revokedGrant = true; expect(await json(today(t))).toEqual({ ok: true, connected: true, reason: 'house', doses: [] })
  })
})

describe('spuntare', () => {
  it('scrive lo stesso record dell\'app, si annulla, e non riscrive se è già così', async () => {
    const t = await connect()
    const r = await json(take(t, 'a'))
    expect(r.doses.find((d: any) => d.id === 'a').taken).toBe(true)
    const at = '2026-12-30T10:00:00.000Z'
    expect(db.supplementLogs[`a|${TODAY}|0`]).toEqual({ key: `a|${TODAY}|0`, supplementId: 'a', memberId: 'm1', date: TODAY, slot: '0', takenAt: at, taken: true, updatedAt: at, by: 'm1' })
    expect(dosesOn(db as unknown as AppDatabase, 'm1', TODAY).find((d) => d.supplement.id === 'a')!.taken).toBe(true)
    await take(t, 'a'); expect(writes).toBe(1)
    expect((await json(take(t, 'a', '0', false))).doses.find((d: any) => d.id === 'a').taken).toBe(false)
    expect(db.supplementLogs[`a|${TODAY}|0`].takenAt).toBe(at)
  })
  it('se il file cambia mentre scrive, rilegge e tiene la modifica dell\'altro', async () => {
    const t = await connect(); await today(t)
    onRead = () => { onRead = null; version++; db.supplementLogs['z|other'] = { taken: true } }
    await take(t, 'a')
    expect(Object.keys(db.supplementLogs)).toEqual(expect.arrayContaining(['z|other', `a|${TODAY}|0`])); expect(writes).toBe(1)
    onRead = () => { version++ }
    expect((await take(t, 'c')).status).toBe(503); expect(writes).toBe(1)
  })
  it('non tocca gli integratori di altri, dosi non previste oggi o con dati sbagliati; chi legge soltanto non scrive', async () => {
    const t = await connect()
    for (const [id, slot] of [['z', '0'], ['d', '0'], ['a', '7'], ['nope', '0'], ['__proto__', '0']]) expect((await take(t, id, slot)).status).toBe(200)
    expect(writes).toBe(0)
    expect((await take(t, 'a', '0', 'sì')).status).toBe(400)
    expect((await json(take('x'.repeat(32), 'a'))).connected).toBe(false)
    const b = await connect('bruno'); perms[1].role = 'reader'
    expect((await take(b, 'z')).status).toBe(403); expect(writes).toBe(0)
  })
})
