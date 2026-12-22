import { describe, expect, it } from 'vitest'
import { STARTUP_WINDOW, isSafeMoment } from './updateMoment'

describe('quando applicare un aggiornamento', () => {
  it('in background sempre', () => {
    expect(isSafeMoment({ hidden: true, touched: true, sinceOpen: 1e9 })).toBe(true)
  })
  it('in primo piano solo appena aperta e prima di toccare qualcosa', () => {
    expect(isSafeMoment({ hidden: false, touched: false, sinceOpen: 2000 })).toBe(true)
    expect(isSafeMoment({ hidden: false, touched: true, sinceOpen: 2000 })).toBe(false)
    expect(isSafeMoment({ hidden: false, touched: false, sinceOpen: STARTUP_WINDOW })).toBe(false)
  })
})
