import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App'
import { applyTheme, getTheme } from './lib/theme'
import { initCache } from './state/cache'
import { consumeSessionFromUrl } from './sync/auth'
import { consumeInviteFromUrl } from './sync/invite'

applyTheme(getTheme())

// Liquid Glass: la rifrazione dei bordi usa un filtro SVG dentro backdrop-filter, che solo Chromium applica
if ('userAgentData' in navigator && CSS.supports('backdrop-filter', 'url(#lg-refract)')) document.documentElement.classList.add('lg-refract')

// ritorno dal login con il Worker: salva la sessione, ripulisce l'indirizzo e riapre da solo il flusso di collegamento
if (consumeSessionFromUrl()) { try { sessionStorage.setItem('mealduo:resume-connect', '1') } catch { /* noop */ } }

consumeInviteFromUrl() // link d'invito (#join=<ID famiglia>): si ricorda e sopravvive al giro su Google

registerSW({ immediate: true })

// Liquid Glass: al tocco la luce del pulsante di vetro parte dal punto toccato
document.addEventListener('pointerdown', (e) => {
  const el = (e.target as HTMLElement | null)?.closest?.('.btn-glass') as HTMLElement | null
  if (!el) return
  const r = el.getBoundingClientRect()
  el.style.setProperty('--lg-x', `${e.clientX - r.left}px`)
  el.style.setProperty('--lg-y', `${e.clientY - r.top}px`)
}, { passive: true })

// la copia locale (IndexedDB) si legge prima di mostrare l'app, così parte subito con i dati
void initCache().finally(() => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>))
