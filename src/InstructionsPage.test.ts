import { describe, expect, it } from 'vitest'
import { assembleWithCa65 } from './cc65/cc65'
import { assembleProgram } from './exercises/check'
import { SYNTAX } from './InstructionsPage'

/** Symbols the examples use without defining them. */
const PREAMBLE = 'draw_square = $0700\n'

describe('assembler syntax examples', () => {
  for (const entry of SYNTAX) {
    it(`${entry.title} assembles with both assemblers`, async () => {
      const source = PREAMBLE + entry.code + '\n'
      expect(assembleProgram(source).errors).toEqual([])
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
