// Controllo dei rilasci: ogni PR verso main deve aumentare la versione in package.json (1.0.N → 1.0.N+1, o più).
// Uso: node scripts/check-version-bump.mjs origin/main
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const base = process.argv[2] || 'origin/main'
const now = JSON.parse(readFileSync('package.json', 'utf8')).version
const before = JSON.parse(execFileSync('git', ['show', `${base}:package.json`], { encoding: 'utf8' })).version
const num = (v) => v.split('.').map(Number)
const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (num(a)[i] !== num(b)[i]) return num(a)[i] - num(b)[i]; return 0 }

if (cmp(now, before) <= 0) {
  console.error(`La versione è ${now}, come (o prima di) quella di ${base} (${before}): aumenta l'ultimo numero in package.json e aggiungi le novità in src/data/releases.ts.`)
  process.exit(1)
}
console.log(`Versione ${before} → ${now}: ok`)
