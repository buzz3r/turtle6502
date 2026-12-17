import { describe, expect, it } from 'vitest'
import { assembleWithCa65 } from './cc65/cc65'
import { search, SYNTAX } from './InstructionsPage'

describe('the instruction search', () => {
  it('puts the instruction named by the query first, ahead of every text that has the word', () => {
    const groups = search('and')
    expect(groups[0]).toMatchObject({ title: 'Best match', entries: [{ id: 'AND' }] })
    expect(groups.slice(1).flatMap((g) => g.entries.map((e) => e.id))).toContain('LDA') // "Load and store"
    expect(groups.slice(1).flatMap((g) => g.entries.map((e) => e.id))).not.toContain('AND')
    expect(search('  Lda ')[0].entries.map((e) => e.id)).toEqual(['LDA'])
  })

  it('has no best match for a word that names nothing', () => {
    expect(search('carry')[0].title).not.toBe('Best match')
    expect(search('').map((g) => g.title)).not.toContain('Best match')
  })
})

/** Symbols the examples use without defining them. */
const PREAMBLE = 'draw_square = $0700\n'

describe('assembler syntax examples', () => {
  for (const entry of SYNTAX) {
    it(`${entry.title} assembles`, async () => {
      const source = PREAMBLE + entry.code + '\n'
      expect((await assembleWithCa65(source)).errors).toEqual([])
    })
  }

  it('give the bytes the page promises', async () => {
    const bytes = async (code: string) => (await assembleWithCa65(code + '\n')).segments.flatMap((s) => s.bytes)
    expect(await bytes('    lda #<320\n    ldx #>320\n    .byte <-8')).toEqual([0xa9, 0x40, 0xa2, 0x01, 0xf8])
    expect(await bytes("    lda #'A'")).toEqual([0xa9, 0x41])
    expect(await bytes('    .res 4, $FF')).toEqual([0xff, 0xff, 0xff, 0xff])
  })
})
