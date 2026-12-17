import { describe, expect, it } from 'vitest'
import { runProgram } from '../exercises/check'
import { bitTest, logic, shift, type LogicOp, type ShiftOp } from './bits'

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

const OPERANDS = [0x00, 0x0f, 0x5a, 0x81, 0xf0, 0xff]

/** Run a loop over every byte value; `body` turns A = table,x into results,x. */
async function overAllBytes(body: string) {
  const { machine, finished } = await runProgram(`
tmp = $10
    ldx #0
loop:
    lda table,x
${body}
    sta results,x
    inx
    bne loop
    brk
table:
${allBytes}
results:
    .res 256
`)
  expect(finished).toBe(true)
  const at = machine.loadedProgram!.symbols.get('results')!
  return Array.from({ length: 256 }, (_, v) => machine.peek(at + v))
}

describe('logic', () => {
  it('matches the emulated 6502 for AND, ORA and EOR', async () => {
    for (const op of ['AND', 'ORA', 'EOR'] as LogicOp[]) {
      for (const value of OPERANDS) {
        const got = await overAllBytes(`    ${op.toLowerCase()} #${value}`)
        expect(got).toEqual(Array.from({ length: 256 }, (_, a) => logic(op, a, value)))
      }
    }
  })

  it('bitTest matches the flags BIT sets', async () => {
    for (const a of OPERANDS) {
      // The tested byte comes from the table, A is the mask. PHP + PLA reads the flags.
      const got = await overAllBytes(`    sta tmp\n    lda #${a}\n    bit tmp\n    php\n    pla\n    and #%11000010`)
      const want = Array.from({ length: 256 }, (_, v) => {
        const f = bitTest(a, v)
        return (f.n << 7) | (f.v << 6) | (f.z << 1)
      })
      expect(got).toEqual(want)
    }
  })
})
