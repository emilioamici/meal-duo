/**
 * End-to-end delle novità e della versione (Playwright, modalità demo locale).
 */
const { chromium, devices } = require('playwright')
const { version } = require('../package.json')
// titolo della voce più recente (it/en) e versione precedente, letti da releases.ts: il test non invecchia a ogni PR
const rel = require('fs').readFileSync(__dirname + '/../src/data/releases.ts', 'utf8')
const titleIt = rel.match(/title: \{ it: '((?:[^'\\]|\\.)*)'/)[1].replace(/\\'/g, "'")
const titleEn = rel.match(/title: \{ it: '(?:[^'\\]|\\.)*', en: '((?:[^'\\]|\\.)*)'/)[1].replace(/\\'/g, "'")
const prev = version.replace(/\.(\d+)$/, (_, n) => '.' + (Number(n) - 1))

let failures = 0
const ok = (c, m) => { console.log(c ? 'ok  :' : 'FAIL:', m); if (!c) failures++ }

async function open(browser, init = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], locale: 'it-IT', serviceWorkers: 'block' })
  await ctx.addInitScript((kv) => { try { for (const [k, v] of Object.entries(kv)) if (localStorage.getItem('__seeded') === null) localStorage.setItem(k, v); localStorage.setItem('__seeded', '1') } catch {} }, init)
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message))
  await page.goto('http://localhost:4174/'); await page.waitForTimeout(800)
  await page.getByText(/Prova senza account|without an account|demo/i).first().click(); await page.waitForTimeout(1000)
  return { ctx, page, errs }
}
const seen = (page) => page.evaluate(() => localStorage.getItem('mealduo:seenVersion'))

;(async () => {
  const browser = await chromium.launch()

  // chi aveva visto la versione precedente vede le novità una sola volta
  let a = await open(browser, { 'mealduo:seenVersion': prev })
  ok(await a.page.getByRole('dialog', { name: /Novità dell'aggiornamento/ }).count() === 1, 'dopo l\'aggiornamento compare «Novità dell\'aggiornamento»')
  ok(await a.page.getByText(`Versione ${version}`).count() === 1, `mostra la versione ${version}`)
  ok(await a.page.getByText(titleIt).count() > 0, 'e cosa è cambiato')
  await a.page.getByRole('button', { name: 'Ho capito' }).click(); await a.page.waitForTimeout(700)
  ok(await a.page.getByRole('dialog').count() === 0 && (await seen(a.page)) === version, 'chiuso: la versione è ricordata')
  await a.page.reload(); await a.page.waitForTimeout(900)
  await a.page.getByText('Prova senza account', { exact: false }).first().click().catch(() => {}); await a.page.waitForTimeout(800)
  ok(await a.page.getByRole('dialog').count() === 0, 'riaprendo l\'app non compare più')

  // versione e cronologia dalle Impostazioni
  await a.page.getByRole('button', { name: 'Impostazioni', exact: true }).first().click(); await a.page.waitForTimeout(500)
  await a.page.getByRole('button', { name: /Info sull’app/ }).click(); await a.page.waitForTimeout(500)
  ok((await a.page.getByTestId('app-version').innerText()).includes(version), 'in «Info sull’app» c\'è il numero di versione')
  ok(await a.page.getByTestId('duoapps-link').getAttribute('href') === 'https://duoapps.it', 'e il link a duoapps.it')
  const guide = await a.page.getByTestId('guide-link').getAttribute('href')
  ok(/info\.html$/.test(guide) && (await a.page.request.get(new URL(guide, a.page.url()).href)).ok(), 'la guida all\'uso porta a una pagina che esiste')
  ok(await a.page.getByTestId('app-author').getByRole('link').count() === 3, 'chi ha creato l\'app, con i tre collegamenti')
  await a.page.getByRole('button', { name: /Aggiungi alla schermata Home/ }).click(); await a.page.waitForTimeout(500)
  ok(await a.page.getByRole('dialog').getByText(/Apri Meal Duo in Safari/).count() === 1, 'su iPhone la guida all\'installazione parte dai passi per iPhone')
  await a.page.getByRole('button', { name: 'Ho capito' }).click(); await a.page.waitForTimeout(600)
  await a.page.getByTestId('app-info').getByRole('button', { name: 'Novità' }).click(); await a.page.waitForTimeout(600)
  ok(await a.page.getByRole('dialog', { name: 'Novità' }).count() === 1 && await a.page.getByRole('dialog', { name: 'Novità' }).getByText(`Versione ${version}`).count() === 1, '«Novità» riapre la cronologia')
  ok(a.errs.length === 0, 'nessun errore di pagina')
  await a.ctx.close()

  // prima installazione, senza dati: niente da raccontare
  const b = await open(browser)
  ok(await b.page.getByRole('dialog').count() === 0 && (await seen(b.page)) === version, 'prima installazione: nessun foglio, la versione viene solo ricordata')
  await b.ctx.close()

  // inglese
  const c = await open(browser, { 'mealduo:seenVersion': prev, 'mealduo:lang': 'en' })
  ok(await c.page.getByRole('dialog', { name: /What's new in this update/ }).count() === 1 && await c.page.getByText(titleEn).count() > 0, 'in inglese testi e novità sono in inglese')
  await c.ctx.close()

  await browser.close()
  if (failures) { console.log(`\n${failures} controlli falliti`); process.exit(1) }
  console.log('\ntutto ok')
})().catch((e) => { console.error(e); process.exit(1) })
