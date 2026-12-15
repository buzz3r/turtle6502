import { describe, expect, it } from 'vitest'
import { runProgram } from '../exercises/check'
import { adc, chain, sbc, toSigned, traceCalls, type Bit, type CallLine } from './arith'

const allBytes = Array.from(
  { length: 16 },
  (_, row) => '    .byte ' + Array.from({ length: 16 }, (_, j) => row * 16 + j).join(', '),
).join('\n')

describe('adc and sbc', () => {
  it('match the emulated 6502 for every A, with a spread of operands and both carries', async () => {
    for (const op of ['adc', 'sbc'] as const) {
      for (const operand of [0x00, 0x01, 0x10, 0x3f, 0x40, 0x7f, 0x80, 0x81, 0xc0, 0xfe, 0xff]) {
        for (const carry of [0, 1] as Bit[]) {
          // A runs through every byte; record each result and the flags.
          const { machine, finished } = await runProgram(`
    ldx #0
loop:
    lda table,x
    ${carry ? 'sec' : 'clc'}
    ${op} #${operand}
    sta results,x
    php
    pla
    sta flags,x
    inx
    bne loop
    brk
table:
${allBytes}
results:
    .res 256
flags:
    .res 256
`)
          expect(finished).toBe(true)
          const symbols = machine.loadedProgram!.symbols
          const fn = op === 'adc' ? adc : sbc
          for (let a = 0; a < 256; a++) {
            const p = machine.peek(symbols.get('flags')! + a)
            const got = {
              value: machine.peek(symbols.get('results')! + a),
              carry: p & 1,
              overflow: (p >> 6) & 1,
            }
            expect(got, `${op} ${a} ${operand} C=${carry}`).toEqual(fn(a, operand, carry))
          }
        }
      }
    }
  })
})

describe('chain', () => {
  it('adds 16-bit numbers byte by byte', () => {
    const r = chain('add', 248, 36)
    expect(r.value).toBe(284)
    expect(r.carry).toBe(0)
    expect(r.steps.map((s) => s.carryOut)).toEqual([1, 0])
  })
  it('subtracts, with the carry clear after a borrow', () => {
    expect(chain('sub', 300, 320)).toMatchObject({ value: 65516, carry: 0 })
    expect(chain('sub', 320, 300)).toMatchObject({ value: 20, carry: 1 })
  })
  it('reads signed bytes', () => {
    expect([0, 0x7f, 0x80, 0xff].map(toSigned)).toEqual([0, 127, -128, -1])
  })
})

describe('traceCalls', () => {
  const program: CallLine[] = [
    { addr: 0x600, size: 3, label: 'main', text: 'jsr sub', call: 'sub' },
    { addr: 0x603, size: 1, text: 'brk', end: true },
    { addr: 0x604, size: 1, label: 'sub', text: 'rts', ret: true },
  ]
  it('pushes the return address minus one, high byte first, and returns after the JSR', () => {
    const states = traceCalls(program)
    expect(states.map((s) => s.pc)).toEqual([0x600, 0x604, 0x603])
    expect(states[1].sp).toBe(0xfd)
    expect(states[1].stack.get(0x1ff)).toBe(0x06)
    expect(states[1].stack.get(0x1fe)).toBe(0x02)
    expect(states[2].sp).toBe(0xff)
  })
})
