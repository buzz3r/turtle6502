import { describe, expect, it } from 'vitest'
import { assembleProgram, checkProgram } from '../exercises/check'
import { chipOf } from '../exercises/chips'
import { EXERCISES } from '../exercises/exercises'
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
    const result = checkProgram(ex, await assembleWithCa65(ex.solution!))
    expect(result.items.filter((i) => !i.ok)).toEqual([])
  })
})

describe('ca65 and the built-in assembler agree', () => {
  for (const ex of EXERCISES) {
    for (const [kind, source] of [
      ['starter', ex.starter],
      ['solution', ex.solution],
    ] as const) {
      if (!source) continue
      it(`${ex.id} ${kind}`, async () => {
        const chip = chipOf(ex).def
        const builtin = assembleProgram(source, chip)
        const real = await assembleWithCa65(source, chip)
        if (kind === 'starter' && ex.starterError) {
          // Both reject it, for the same reason.
          expect(real.errors[0]?.message).toMatch(ex.starterError)
          expect(builtin.errors[0]?.message).toMatch(ex.starterError)
          expect(real.errors[0].line).toBe(builtin.errors[0].line)
          return
        }
        expect(real.errors).toEqual([])
        expect(bytesOf(real)).toEqual(bytesOf(builtin))
        expect([...real.addrToLine]).toEqual([...builtin.addrToLine])
        expect(real.instructions.map((i) => i.mnemonic)).toEqual(builtin.instructions.map((i) => i.mnemonic))
      })
    }
  }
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
