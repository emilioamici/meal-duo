/**
 * End-to-end di piani ricorrenti / settimana per settimana, data di fine, storico e report Excel (modalità demo locale).
 */
const { chromium, devices } = require('playwright')
const fs = require('fs')

let failures = 0
const ok = (c, m) => { console.log(c ? 'ok  :' : 'FAIL:', m); if (!c) failures++ }

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ ...devices['iPhone 14'], locale: 'it-IT', serviceWorkers: 'block', acceptDownloads: true })
  await ctx.addInitScript(() => { try { if (localStorage.getItem('__s') === null) { localStorage.setItem('mealduo:seenVersion', '99.0.0'); localStorage.setItem('__s', '1') } } catch {} })
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message))
  await page.goto('http://localhost:4174/'); await page.waitForTimeout(800)
  await page.getByText(/Prova senza account|demo/i).first().click(); await page.waitForTimeout(1000)
  await page.getByRole('button', { name: 'Piano', exact: true }).first().click(); await page.waitForTimeout(500)

  await page.getByTestId('plan-settings-btn').click(); await page.waitForTimeout(400)
  ok(await page.getByTestId('recurrence-card').count() === 1, 'le Impostazioni del piano hanno la scelta di ricorrenza')
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  ok(await page.getByTestId('week-setup').count() === 0, 'di base il piano è ricorrente: nessuna impostazione settimana')

  // import JSON della settimana prossima con il piano ricorrente: questa settimana non cambia
  const openImport = async () => {
    await page.getByRole('button', { name: 'Azioni piano' }).click(); await page.waitForTimeout(400)
    await page.getByRole('button', { name: /Piano in JSON/ }).click(); await page.waitForTimeout(500)
    await page.getByRole('button', { name: 'Importa piano', exact: true }).click(); await page.waitForTimeout(500)
  }
  const pad = (n) => String(n).padStart(2, '0')
  const mon = new Date(); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7) + 7)
  const next = `${mon.getFullYear()}-${pad(mon.getMonth() + 1)}-${pad(mon.getDate())}`
  const days = page.getByRole('button', { name: /^Lun/ })
  const before = await days.first().innerText()
  await openImport()
  ok(await page.getByTestId('import-week').locator('select').inputValue() === 'recurring', 'guardando questa settimana, un file senza date va sul piano ricorrente')
  await page.getByLabel('JSON del piano').fill(JSON.stringify({ days: [{ date: next, meals: [{ name: 'Pranzo', items: [{ name: 'Riso basmati', quantity: 99, unit: 'g' }] }] }] })); await page.waitForTimeout(400)
  ok(await page.getByTestId('import-week').count() === 0 && /Lun/.test(await page.getByTestId('import-dates').innerText()), 'con le date nel file l\'anteprima elenca solo quei giorni')
  if (process.env.SHOTS) { await page.getByTestId('import-dates').scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/import-date.png` }) }
  await page.getByRole('button', { name: /Importa piano di/ }).click(); await page.waitForTimeout(700)
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  ok(await page.getByTestId('week-override').count() === 1 && /1 pasti · 1 alimenti/.test(await days.first().innerText()), 'dopo l\'import si vede la settimana prossima con il suo piano')
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/settimana-importata.png` })
  await openImport()
  ok(await page.getByTestId('import-week').locator('select').inputValue() === next, 'guardando un\'altra settimana, un file senza date va in quella')
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/import-settimana.png` })
  await page.keyboard.press('Escape'); await page.waitForTimeout(400); await page.keyboard.press('Escape'); await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Settimana precedente' }).click(); await page.waitForTimeout(400)
  ok(await page.getByTestId('week-override').count() === 0 && await days.first().innerText() === before, 'questa settimana è rimasta com\'era')
  await page.getByRole('button', { name: 'Settimana successiva' }).click(); await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Torna al piano ricorrente' }).click(); await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Conferma' }).click(); await page.waitForTimeout(500)
  ok(await page.getByTestId('week-override').count() === 0 && await days.first().innerText() === before, '«Torna al piano ricorrente» toglie il piano di quella settimana')
  await page.getByRole('button', { name: 'Settimana precedente' }).click(); await page.waitForTimeout(400)

  // data di fine: ieri → oggi non c'è più piano
  await page.getByTestId('plan-settings-btn').click(); await page.waitForTimeout(300)
  await page.getByRole('checkbox', { name: 'Imposta una data di fine' }).check()
  const y = new Date(Date.now() - 86400000 * 7); const iso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`
  await page.getByLabel('Ultimo giorno del piano').fill(iso); await page.waitForTimeout(400)
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  ok(await page.getByTestId('plan-ended').count() === 1, 'con la data di fine nel passato la settimana corrente risulta terminata')
  await page.getByTestId('plan-settings-btn').click(); await page.waitForTimeout(300)
  await page.getByRole('checkbox', { name: 'Imposta una data di fine' }).uncheck(); await page.waitForTimeout(400)
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  ok(await page.getByTestId('plan-ended').count() === 0, 'togliendo la data di fine il piano torna valido')

  // una settimana alla volta: la prossima settimana non ha piano
  await page.getByTestId('plan-settings-btn').click(); await page.waitForTimeout(300)
  await page.getByRole('button', { name: 'Una alla volta' }).click(); await page.waitForTimeout(400)
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  ok(await page.getByTestId('week-setup').count() === 1, 'in «Una alla volta» la settimana senza piano propone di crearlo')
  await page.getByRole('button', { name: 'Copia dal piano ricorrente' }).click(); await page.waitForTimeout(400)
  ok(await page.getByTestId('week-setup').count() === 0, 'dopo la copia la settimana ha il suo piano')
  await page.getByRole('button', { name: 'Settimana successiva' }).click(); await page.waitForTimeout(400)
  ok(await page.getByTestId('week-setup').count() === 1, 'la settimana dopo è ancora da creare')
  await page.getByRole('button', { name: /Copia dalla settimana del/ }).click(); await page.waitForTimeout(400)
  ok(await page.getByTestId('week-setup').count() === 0, 'si può copiare da una settimana già pianificata')

  // storico + report
  await page.getByRole('button', { name: 'Storico', exact: true }).first().click(); await page.waitForTimeout(400)
  await page.getByTestId('open-report').click(); await page.waitForTimeout(400)
  ok(await page.getByTestId('report-card').count() === 1, 'lo Storico ha il report Excel')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Scarica Excel' }).click()])
  const path = await dl.path(); const buf = fs.readFileSync(path)
  ok(/^meal-duo-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.xlsx$/.test(dl.suggestedFilename()) && buf[0] === 0x50 && buf[1] === 0x4b, 'scarica un .xlsx valido (zip)')

  // svuota lista e svuota dispensa
  const shot = async (n) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }) }
  const btn = (name) => page.getByRole('button', { name, exact: true })
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(400)
  await btn('Spesa').first().click(); await page.waitForTimeout(600)
  await page.getByRole('checkbox', { name: /: preso$/ }).first().click(); await page.waitForTimeout(1800)
  await btn('Svuota lista').scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await shot('lista')
  await btn('Svuota lista').click(); await page.waitForTimeout(500); await shot('lista-conferma')
  await btn('Conferma').click(); await page.waitForTimeout(900); await shot('lista-vuota')
  ok(await page.getByRole('checkbox', { name: /: (preso|da comprare)$/ }).count() === 0 && await btn('Svuota lista').count() === 0, '«Svuota lista» toglie tutti gli articoli e gli extra')
  ok(await page.getByRole('button', { name: /Ripristina/ }).count() === 1, 'dopo «Svuota lista» gli articoli del piano si possono ripristinare')
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(400)
  await btn('Dispensa').click(); await page.waitForTimeout(500)
  const inPantry = page.getByRole('button', { name: /^Modifica .* in dispensa$/ })
  ok(await inPantry.count() > 0, 'ciò che era già preso resta in dispensa')
  await btn('Svuota dispensa').scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await shot('dispensa')
  await btn('Svuota dispensa').click(); await page.waitForTimeout(500)
  await btn('Conferma').click(); await page.waitForTimeout(700); await shot('dispensa-vuota')
  ok(await inPantry.count() === 0 && await btn('Svuota dispensa').count() === 0, '«Svuota dispensa» azzera tutte le giacenze')
  await page.evaluate(() => window.scrollTo(0, 0)); await btn('Lista').click(); await page.waitForTimeout(600); await shot('lista-ricalcolata')
  ok(await page.getByRole('checkbox', { name: /: preso$/ }).count() === 1, 'svuotata la dispensa, l’articolo già preso torna da comprare')
  ok(errs.length === 0, 'nessun errore di pagina: ' + errs.join(' | '))
  await browser.close()
  process.exit(failures ? 1 : 0)
})()
