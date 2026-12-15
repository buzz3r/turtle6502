import { describe, expect, it } from 'vitest'
import { checkProgram } from '../exercises/check'
import { EXERCISES } from '../exercises/exercises'
import { ENCODING_EXAMPLES } from '../lessons/Explorers'
import { assembleWithCa65, LOAD_ADDRESS, parseErrors } from './cc65'

const bytesOf = (r: { segments: { bytes: number[] }[] }) => r.segments.flatMap((s) => s.bytes)

describe('assembleWithCa65', () => {
  it('assembles and links a program at $0600', async () => {
    const r = await assembleWithCa65('loop:\n    lda #1\n    sta FORWARD\n    bne loop\n    brk\n')
    expect(r.errors).toEqual([])
    expect(r.entry).toBe(LOAD_ADDRESS)
    expect(bytesOf(r)).toEqual([0xa9, 0x01, 0x8d, 0x00, 0xd0, 0xd0, 0xf9, 0x00])
    expect(r.symbols.get('loop')).toBe(0x0600)
  })

  it('maps instruction addresses to source lines, skipping data', async () => {
    const r = await assembleWithCa65('; comment\n    lda #1\n    brk\ntable: .byte $a9, 2\n')
    expect([...r.addrToLine]).toEqual([
      [0x0600, 2],
      [0x0602, 3],
    ])
    expect(r.instructions.map((i) => i.mnemonic)).toEqual(['LDA', 'BRK'])
  })

  it('reports assembler errors with line numbers', async () => {
    const r = await assembleWithCa65('    nop\n    lda #300\n    lda missing\n')
    expect(r.ok).toBe(false)
    expect(r.errors[0]).toEqual({ line: 2, message: 'Range error (300 not in [0..255])' })
  })

  it('reports undefined symbols', async () => {
    const r = await assembleWithCa65('    lda missing\n')
    expect(r.errors).toEqual([{ line: 1, message: "Symbol 'missing' is undefined" }])
  })

  it('produces programs the checker accepts', async () => {
    const ex = EXERCISES.find((e) => e.id === 'loop-square')!
    const result = await checkProgram(ex, await assembleWithCa65(ex.solution!))
    expect(result.items.filter((i) => !i.ok)).toEqual([])
  })
})

describe('the encoding explorer', () => {
  it.each(ENCODING_EXAMPLES)('assembles its example %s to one instruction', async (example) => {
    const r = await assembleWithCa65(`    ${example}\n`)
    expect(r.errors).toEqual([])
    expect(r.instructions).toHaveLength(1)
  })
})

describe('parseErrors', () => {
  it('reads located and general errors', () => {
    const out = 'main.s(3): Warning: Ignored\nmain.s(4): Error: Bad thing\nld65: Error: Memory area overflow'
    expect(parseErrors(out, 'ld65')).toEqual([
      { line: 4, message: 'Bad thing' },
      { line: 0, message: 'ld65: Memory area overflow' },
    ])
  })
})
