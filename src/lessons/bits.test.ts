import { describe, expect, it } from 'vitest'
import { runProgram } from '../exercises/check'
import { shift, type ShiftOp } from './bits'

/** `.byte 0, 1, … 255`, 16 values per line. */
const allBytes = Array.from(
  { length: 16 },
  (_, row) => '    .byte ' + Array.from({ length: 16 }, (_, j) => row * 16 + j).join(', '),
).join('\n')

describe('shift', () => {
  it('matches the emulated 6502 for every op, value and carry', async () => {
    for (const op of ['ASL', 'LSR', 'ROL', 'ROR'] as ShiftOp[]) {
      for (const carry of [0, 1] as const) {
        // Shift every byte value in a table in memory, and record each carry.
        const { machine, finished } = await runProgram(`
    ldx #0
loop:
    ${carry ? 'sec' : 'clc'}
    ${op.toLowerCase()} table,x
    lda #0
    rol a           ; A = the carry
    sta carries,x
    inx
    bne loop
    brk
table:
${allBytes}
carries:
    .res 256
`)
        expect(finished).toBe(true)
        const symbols = machine.loadedProgram!.symbols
        const got = Array.from({ length: 256 }, (_, v) => ({
          value: machine.peek(symbols.get('table')! + v),
          carry: machine.peek(symbols.get('carries')! + v),
        }))
        expect(got).toEqual(Array.from({ length: 256 }, (_, v) => shift(op, v, carry)))
      }
    }
  })
})
