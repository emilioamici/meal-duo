// Controllo dei rilasci: ogni PR verso main deve aumentare la versione in package.json (1.0.N → 1.0.N+1, o più),
// con la stessa versione in package-lock.json e in cima a src/data/releases.ts.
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
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
if (lock.version !== now || lock.packages?.['']?.version !== now) {
  console.error(`package-lock.json ha la versione ${lock.version}, package.json ${now}: usa «npm version <nuova> --no-git-tag-version», che le cambia insieme.`)
  process.exit(1)
}
const release = readFileSync('src/data/releases.ts', 'utf8').match(/^\s*version: '([^']+)'/m)?.[1]
if (release !== now) {
  console.error(`La prima voce di src/data/releases.ts è ${release}, package.json ${now}: aggiungi in cima le novità della versione ${now}.`)
  process.exit(1)
}
console.log(`Versione ${before} → ${now}: ok`)
