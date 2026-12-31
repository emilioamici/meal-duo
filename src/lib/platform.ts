/** Dispositivo in uso e app già nella schermata Home (per la guida all'installazione). Come in Money Duo e Password Duo. */
export type Platform = 'ios' | 'android' | 'desktop'

/** iPhone e iPad (anche l'iPad che si presenta come Mac: ha lo schermo tattile), poi Android, altrimenti computer. */
export function detectPlatform(ua: string, touchPoints = 0): Platform {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) return 'ios'
  return /Android/i.test(ua) ? 'android' : 'desktop'
}

/** True se l'app è aperta dalla schermata Home e non da una scheda del browser. */
export function isInstalled(): boolean {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  } catch { return false }
}
