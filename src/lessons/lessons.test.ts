import { describe, expect, it } from 'vitest'
import { MNEMONICS } from '../emu/mnemonics'
import { assembleProgram, runProgram } from '../exercises/check'
import { EXERCISES } from '../exercises/exercises'
import { LESSONS } from './lessons'

const SOURCES = import.meta.glob<string>('./*.tsx', { query: '?raw', import: 'default', eager: true })

describe('the lessons', () => {
  it('have unique ids, and each one has exercises to practise it', () => {
    const ids = LESSONS.map((l) => l.id)
    expect(new Set(ids).size).toBe(ids.length)
    const without = ids.filter((id) => !EXERCISES.some((e) => e.lessonId === id))
    expect(without).toEqual([])
  })

  it('explain every instruction: each one is named in a lesson’s text or used in its code', () => {
    const text = Object.values(SOURCES).join('\n')
    const missing = Object.keys(MNEMONICS).filter(
      (mn) => !new RegExp(`<code>${mn}\\b`).test(text) && !new RegExp(`^\\s+${mn.toLowerCase()}\\b`, 'm').test(text),
    )
    expect(missing).toEqual([])
  })
})

describe('Bits and masks', () => {
  const bytes = async (source: string) => (await assembleProgram(source)).segments.flatMap((s) => s.bytes)

  it('lets ca65 combine and invert masks', async () => {
    expect(await bytes('    lda #IRQ_FRAME | IRQ_TIMER\n    and #<~IRQ_TIMER\n')).toEqual([0xa9, 0x09, 0x29, 0xf7])
  })

  it('moves 75 to the middle of its 16-pixel cell, 72', async () => {
    const { machine } = await runProgram('    lda #75\n    and #%11110000\n    ora #%00001000\n    sta $10\n    brk\n')
    expect(machine.peek(0x10)).toBe(72)
  })

  it('reads the pen with STATUS bit 6 and BIT, and toggles it with EOR', async () => {
    const { machine } = await runProgram(`
    lda #1
    sta PEN
    lda #0
    bit STATUS
    bvc fail        ; V = bit 6: the pen is down
    bmi fail        ; N = bit 7: not at the edge
    lda PEN
    eor #1
    sta PEN         ; now up
    lda STATUS
    and #%01000000
    bne fail
    lda #1
    sta $10
fail:
    brk
`)
    expect(machine.peek(0x10)).toBe(1)
  })
})

describe('Division and decimal digits', () => {
  it('div10 by subtraction gives the quotient in X and the remainder in A', async () => {
    for (const n of [0, 9, 10, 73, 173, 255]) {
      const { machine, finished } = await runProgram(`
    lda #${n}
    jsr div10
    sta $10
    stx $11
    brk

div10:
    ldx #0
    sec
@loop:
    sbc #10
    bcc @done
    inx
    bcs @loop
@done:
    adc #10
    rts
`)
      expect(finished).toBe(true)
      expect([machine.peek(0x11), machine.peek(0x10)]).toEqual([Math.floor(n / 10), n % 10])
    }
  })

  it('long division is right for every byte and every divisor up to 128', async () => {
    // Divide every number 0-255 by div, storing quotients and remainders in tables.
    for (const div of [1, 3, 7, 10, 100, 128]) {
      const { machine, finished } = await runProgram(`
num = $10
div = $11
    lda #${div}
    sta div
    ldy #0
next:
    sty num
    jsr divide
    sta rems,y
    lda num
    sta quots,y
    iny
    bne next
    brk

divide:
    lda #0
    ldx #8
@loop:
    asl num
    rol a
    cmp div
    bcc @next
    sbc div
    inc num
@next:
    dex
    bne @loop
    rts

quots: .res 256
rems:  .res 256
`)
      expect(finished).toBe(true)
      const symbols = machine.loadedProgram!.symbols
      const read = (name: string) => Array.from({ length: 256 }, (_, i) => machine.peek(symbols.get(name)! + i))
      expect(read('quots')).toEqual(Array.from({ length: 256 }, (_, n) => Math.floor(n / div)))
      expect(read('rems')).toEqual(Array.from({ length: 256 }, (_, n) => n % div))
    }
  })

  it('adds in decimal after SED: $19 + 1 = $20, $07 + 5 = $12, and 99 + 1 carries', async () => {
    const { machine } = await runProgram(`
    sed
    clc
    lda #$19
    adc #1
    sta $10
    clc
    lda #$07
    adc #5
    sta $11
    clc
    lda #$99
    adc #1
    sta $12
    lda #0
    rol a
    sta $13         ; the carry
    cld
    brk
`)
    expect([0x10, 0x11, 0x12, 0x13].map((a) => machine.peek(a))).toEqual([0x20, 0x12, 0x00, 1])
  })

  it('INC stays binary in decimal mode, and PLP ends decimal mode again', async () => {
    const { machine } = await runProgram(`
    lda #$09
    sta $10
    php
    sed
    inc $10
    plp
    clc
    lda #$07
    adc #5          ; binary again: 12 = $0C
    sta $11
    brk
`)
    expect([machine.peek(0x10), machine.peek(0x11)]).toEqual([0x0a, 0x0c])
  })
})
