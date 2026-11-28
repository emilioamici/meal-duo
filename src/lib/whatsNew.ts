import { RELEASES, type Release } from '../data/releases'
import { APP_VERSION, compareVersions } from './version'

const KEY = 'mealduo:seenVersion'
const MAX_NEW = 5

export const seenVersion = (): string | null => { try { return localStorage.getItem(KEY) } catch { return null } }
export const markSeen = (v: string = APP_VERSION): void => { try { localStorage.setItem(KEY, v) } catch { /* noop */ } }

/**
 * Le novità da mostrare a chi ha visto l'ultima volta `seen`: le versioni successive, fino a quella in uso (al massimo 5).
 * Chi non ha mai visto nulla (`null`) vede solo l'ultima.
 */
export function releasesToShow(seen: string | null, current: string = APP_VERSION, releases: Release[] = RELEASES): Release[] {
  const upTo = releases.filter((r) => compareVersions(r.version, current) <= 0)
  if (seen === null) return upTo.slice(0, 1)
  return upTo.filter((r) => compareVersions(r.version, seen) > 0).slice(0, MAX_NEW)
}
