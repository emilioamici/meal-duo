import { describe, expect, it } from 'vitest'
import { buildXlsx, crc32, excelSerial, xmlText } from './xlsx'

const dec = new TextDecoder()

/** Lettore ZIP rigoroso (indipendente dallo scrittore): controlla firme, CRC, dimensioni e coerenza tra directory centrale e intestazioni locali. */
function readZip(b: Uint8Array): Map<string, string> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let e = b.length - 22
  expect(v.getUint32(e, true)).toBe(0x06054b50)
  const n = v.getUint16(e + 10, true), cdSize = v.getUint32(e + 12, true), cdOff = v.getUint32(e + 16, true)
  expect(cdOff + cdSize).toBe(e)
  const out = new Map<string, string>()
  let o = cdOff
  for (let i = 0; i < n; i++) {
    expect(v.getUint32(o, true)).toBe(0x02014b50)
    const method = v.getUint16(o + 10, true), crc = v.getUint32(o + 16, true), csize = v.getUint32(o + 20, true), usize = v.getUint32(o + 24, true)
    const nl = v.getUint16(o + 28, true), xl = v.getUint16(o + 30, true), cl = v.getUint16(o + 32, true), lo = v.getUint32(o + 42, true)
    const name = dec.decode(b.subarray(o + 46, o + 46 + nl))
    expect(v.getUint32(lo, true)).toBe(0x04034b50)
    expect(v.getUint32(lo + 14, true)).toBe(crc)
    const lnl = v.getUint16(lo + 26, true), lxl = v.getUint16(lo + 28, true)
    expect(dec.decode(b.subarray(lo + 30, lo + 30 + lnl))).toBe(name)
    expect(method).toBe(0); expect(csize).toBe(usize)
    const data = b.subarray(lo + 30 + lnl + lxl, lo + 30 + lnl + lxl + usize)
    expect(crc32(data)).toBe(crc)
    out.set(name, dec.decode(data))
    o += 46 + nl + xl + cl
  }
  return out
}

/** Controllo di buona formazione XML: tag annidati e chiusi, nessun «&» o «<» fuori posto nei testi. */
function wellFormed(xml: string): void {
  const stack: string[] = []
  const re = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+="[^"<&]*(?:&(?:amp|lt|gt|quot|apos);[^"<&]*)*")*)\s*(\/?)>|<\?xml[^>]*\?>|([^<]+)/g
  let m: RegExpExecArray | null, last = 0
  while ((m = re.exec(xml))) {
    expect(m.index).toBe(last); last = re.lastIndex
    if (m[5] !== undefined) { expect(m[5].replace(/&(amp|lt|gt|quot|apos);/g, '')).not.toMatch(/[&<>]/); continue }
    if (m[2]) { if (m[1]) expect(stack.pop()).toBe(m[2]); else if (!m[4]) stack.push(m[2]) }
  }
  expect(last).toBe(xml.length); expect(stack).toEqual([])
}

describe('buildXlsx', () => {
  const sheets = [
    { name: 'Pasti', rows: [['Data', 'Alimento', 'Quantità'], [{ date: '2026-11-30' }, 'Pane & burro <"light">', 12.5], [{ date: '2027-01-01' }, 'Caffè\u0001 \u{1F600}', null]], widths: [12, 30, 10] },
    { name: 'a:b/c?*[x]', rows: [['x']] },
    { name: 'Pasti', rows: [['y']] },
  ]
  const files = readZip(buildXlsx(sheets))

  it('contiene le parti di un .xlsx e tutte hanno CRC e dimensioni giusti', () => {
    expect([...files.keys()].sort()).toEqual(['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/worksheets/sheet3.xml'])
  })
  it('ogni parte è XML ben formato (testi con & < > virgolette, controlli e emoji compresi)', () => {
    for (const [name, xml] of files) { try { wellFormed(xml) } catch (e) { throw new Error(`${name}: ${(e as Error).message}`) } }
    expect(files.get('xl/worksheets/sheet1.xml')).toContain('Pane &amp; burro &lt;&quot;light&quot;&gt;')
    expect(files.get('xl/worksheets/sheet1.xml')).not.toContain('\u0001')
    expect(files.get('xl/worksheets/sheet1.xml')).toContain('\u{1F600}')
  })
  it('date e numeri sono celle vere (non testo)', () => {
    const x = files.get('xl/worksheets/sheet1.xml')!
    expect(x).toContain(`<c r="A2" s="2"><v>${excelSerial('2026-11-30')}</v></c>`)
    expect(x).toContain('<c r="C2"><v>12.5</v></c>')
    expect(x).not.toContain('r="C3"')                                    // null: cella vuota
    expect(excelSerial('2026-11-30')).toBe(46356); expect(excelSerial('1900-03-01')).toBe(61)
  })
  it('nomi dei fogli validi e unici (≤ 31 caratteri, senza : \\ / ? * [ ])', () => {
    const w = files.get('xl/workbook.xml')!
    const names = [...w.matchAll(/<sheet name="([^"]*)"/g)].map((m) => m[1])
    expect(names).toEqual(['Pasti', 'a b c x', 'Pasti 2'])
    expect(names.every((n) => n.length <= 31 && !/[:\\/?*[\]]/.test(n))).toBe(true)
  })
  it('xmlText', () => { expect(xmlText('a&b<c>"d\'\u0000')).toBe('a&amp;b&lt;c&gt;&quot;d&apos;') })
})
