/**
 * End-to-end dell'aggiornamento automatico (Playwright, modalità demo locale, service worker VERO).
 * Una «nuova versione» si simula cambiando index.html e la sua revisione in sw.js nella cartella servita (argomento 1).
 */
const { chromium, devices } = require('playwright')
const fs = require('fs')
const path = require('path')
const { version } = require('../package.json')
const OUT = process.argv[2]

let failures = 0
const ok = (c, m) => { console.log(c ? 'ok  :' : 'FAIL:', m); if (!c) failures++ }

const html0 = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8')
const sw0 = fs.readFileSync(path.join(OUT, 'sw.js'), 'utf8')
function publish(n) {
  const sw = sw0.replace(/(url:"index\.html",revision:")[^"]*|(revision:")[^"]*(",url:"index\.html")/, (_, a, b, c) => (a ? `${a}e2e${n}` : `${b}e2e${n}${c}`))
  if (sw === sw0) throw new Error('index.html non trovato nel precache di sw.js')
  fs.writeFileSync(path.join(OUT, 'index.html'), html0.replace('</head>', `<meta name="e2e-build" content="${n}"></head>`))
  fs.writeFileSync(path.join(OUT, 'sw.js'), sw)
}
const build = (page) => page.evaluate(() => document.querySelector('meta[name="e2e-build"]')?.content ?? '0').catch(() => 'ricarica')
const waitBuild = async (page, n, ms = 9000) => {
  for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(200)) if (await build(page) === String(n)) return true
  return false
}
const visibility = (page, v) => page.evaluate((s) => {
  Object.defineProperty(document, 'visibilityState', { value: s, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}, v)
/** La versione nuova ha preso il controllo (service worker attivo) ma la pagina è ancora quella vecchia. */
const swReady = (page) => page.evaluate(async (n) => {
  for (let i = 0; i < 50; i++) {
    const r = await navigator.serviceWorker.getRegistration()
    const keys = (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((x) => x.url)))).flat()
    if (!r.installing && !r.waiting && r.active?.state === 'activated' && keys.some((u) => u.includes(`e2e${n}`))) return true
    await new Promise((f) => setTimeout(f, 200))
  }
  return false
}, page.expected)

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ ...devices['iPhone 14'], locale: 'it-IT' })
  await ctx.addInitScript((v) => localStorage.setItem('mealduo:seenVersion', v), version)
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message))
  const go = async (name) => { await page.getByRole('button', { name, exact: true }).first().click(); await page.waitForTimeout(500) }

  await page.goto('http://localhost:4174/')
  await page.getByText('Prova senza account', { exact: false }).first().click()
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(1500)
  ok(await build(page) === '0', 'prima installazione: nessuna ricarica')

  // all'apertura, senza toccare nulla
  publish(1)
  await page.reload()
  ok(await waitBuild(page, 1), 'appena aperta, senza toccare nulla: la nuova versione si applica da sola')
  await page.waitForTimeout(1500)

  // app in uso: la nuova versione arriva ma non interrompe
  await go('Spesa')
  await page.getByRole('button', { name: 'Voce extra' }).first().click(); await page.waitForTimeout(600)
  ok(await page.getByRole('dialog').count() === 1, 'foglio «Voce extra» aperto')
  publish(2); page.expected = 2
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()))
  ok(await swReady(page), 'la nuova versione è installata')
  await page.waitForTimeout(6000)
  ok(await build(page) === '1', 'app in uso: nessuna ricarica')
  await visibility(page, 'hidden'); await page.waitForTimeout(1500)
  ok(await build(page) === '1' && await page.getByRole('dialog').count() === 1, 'in background con un foglio aperto: nessuna ricarica')
  await visibility(page, 'visible')
  await page.getByRole('button', { name: 'Chiudi' }).first().click(); await page.waitForTimeout(700)

  // bozza di testo, anche senza il focus
  await go('Impostazioni')
  const search = page.getByLabel('Cerca alimento')
  if (!(await search.isVisible().catch(() => false))) { await page.getByRole('button', { name: /Catalogo/ }).first().click(); await page.waitForTimeout(400) }
  await search.fill('pol'); await search.blur()
  await visibility(page, 'hidden'); await page.waitForTimeout(1500)
  ok(await build(page) === '1' && await search.inputValue() === 'pol', 'in background con una bozza di testo: nessuna ricarica')
  await visibility(page, 'visible'); await search.click(); await search.fill('')
  await page.waitForTimeout(300)
  ok(await build(page) === '1', 'tolta la bozza, ma con l\'app in uso: nessuna ricarica')
  await visibility(page, 'hidden')
  ok(await waitBuild(page, 2), 'in background senza nulla in sospeso: la nuova versione si applica da sola')

  await page.waitForTimeout(1000)
  ok(errs.length === 0, `nessun errore di pagina${errs.length ? ': ' + errs.join(' | ') : ''}`)
  await browser.close()
  if (failures) { console.log(`\n${failures} controlli falliti`); process.exit(1) }
  console.log('\ntutto ok')
})().catch((e) => { console.error(e); process.exit(1) })
