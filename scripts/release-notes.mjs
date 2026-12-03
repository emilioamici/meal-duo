#!/usr/bin/env node
// Stampa le note (Markdown) di una versione prendendole da src/data/releases.ts (italiano e inglese).
// Usato da .github/workflows/release.yml. Uso: node scripts/release-notes.mjs [versione]
// Il file TypeScript si legge con lo "strip types" di Node 22 (nessuna dipendenza in più).
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const APP_URL = 'https://emilioamici.github.io/meal-duo/'

/** Testo Markdown della voce `r` di releases.ts. */
export function releaseNotes(r) {
  return [
    `## ${r.title.it} · ${r.title.en}`,
    '',
    `_${r.date}_`,
    '',
    '### Italiano',
    ...r.items.map((i) => `- ${i.it}`),
    '',
    '### English',
    ...r.items.map((i) => `- ${i.en}`),
    '',
    '---',
    `App: ${APP_URL} · Le novità si vedono anche nell'app, alla prima apertura dopo l'aggiornamento (Impostazioni → Novità).`,
  ].join('\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const version = process.argv[2] ?? JSON.parse(readFileSync('package.json', 'utf8')).version
  const { RELEASES } = await import(pathToFileURL(new URL('../src/data/releases.ts', import.meta.url).pathname).href)
  const r = RELEASES.find((x) => x.version === version)
  if (!r) { console.error(`Nessuna voce in src/data/releases.ts per la versione ${version}`); process.exit(1) }
  console.log(releaseNotes(r))
}
