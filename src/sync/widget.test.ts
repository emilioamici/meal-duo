import { describe, expect, it } from 'vitest'
import { parseWidgetCode } from './widget'

describe('codice del widget', () => {
  it('accetta trattino, spazi e minuscole; rifiuta il resto', () => {
    expect(parseWidgetCode(' abcd-ef23 ')).toBe('ABCDEF23')
    for (const bad of ['', 'ABCDEF2', 'ABCDEF234', 'ABCDEF10', 'ABCDEFIO']) expect(parseWidgetCode(bad)).toBeNull()
  })
})
