import { describe, expect, it } from 'vitest'
import { assembleProgram } from '../exercises/check'
import { findLesson } from './lessons'
import { EXERCISES } from '../exercises/exercises'
import { Machine } from '../machine/machine'
import { PIXEL_CHIP, PIXEL_SYMBOLS, SCREEN, pixelAddress, pixelMask } from '../machine/pixel'

const run = async (source: string) => {
  const program = await assembleProgram(source, PIXEL_CHIP)
  expect(program.errors).toEqual([])
  const m = new Machine(PIXEL_CHIP)
  m.load(program)
  m.runCycles(100_000)
  expect(m.halted?.reason).toBe('brk')
  return m
}

describe('The Pixel Chip lesson', () => {
  it('exists, and every Pixel Chip exercise links to it or to a game engine lesson', () => {
    expect(findLesson('pixel-chip')?.topic).toBe('Pixel Chip')
    const pixel = EXERCISES.filter((e) => e.chip === 'pixel')
    expect(pixel.length).toBeGreaterThan(0)
    const linked = (id?: string) => id === 'pixel-chip' || (id !== undefined && findLesson(id)?.topic === 'Game engine')
    expect(pixel.filter((e) => !linked(e.lessonId)).map((e) => e.id)).toEqual([])
  })

  it('finds pixel (x, y) in byte SCREEN + y × 8 + x ÷ 8, bit 7 − (x mod 8)', async () => {
    expect(pixelAddress(0, 0)).toBe(SCREEN)
    expect(pixelAddress(13, 2)).toBe(SCREEN + 2 * 8 + 1)
    expect(pixelAddress(63, 31)).toBe(SCREEN + 255)
    expect(pixelMask(13)).toBe(0b00000100) // 13 mod 8 = 5 from the left: bit 2
    const m = await run(`lda #%00000100\nsta SCREEN+${2 * 8 + 1}\nbrk`)
    expect(m.chip.pixel(13, 2)).toBe(true)
  })

  it('lights the top-left pixel and row 1 with the stores in "The screen is memory"', async () => {
    const m = await run(`
    lda #%10000000
    sta SCREEN
    lda #$FF
    ldx #8
row:
    dex
    sta SCREEN+8,x
    bne row
    brk`)
    expect(m.chip.pixel(0, 0)).toBe(true)
    expect(m.chip.pixel(1, 0)).toBe(false)
    for (let x = 0; x < 64; x++) expect(m.chip.pixel(x, 1)).toBe(true)
    expect(m.chip.pixel(0, 2)).toBe(false)
  })

  it('shows the high digit with four LSR and FONT', async () => {
    const m = await run(`
    lda #$3C
    lsr
    lsr
    lsr
    lsr
    sta FONT
    lda #5
    sta DRAW
    brk`)
    // The glyph of 3: ####, ...#, ####, ...#, ####
    const rows = [0, 1, 2, 3, 4].map((y) => [0, 1, 2, 3].map((x) => (m.chip.pixel(x, y) ? '#' : '.')).join(''))
    expect(rows).toEqual(['####', '...#', '####', '...#', '####'])
  })

  it('names registers that exist', () => {
    for (const name of ['CLS', 'SPR_X', 'SPR_Y', 'SPR_LO', 'SPR_HI', 'DRAW', 'COLLIDE', 'FONT', 'KEYS_LO', 'KEYS_HI', 'DELAY', 'SOUND', 'KEY']) {
      expect(PIXEL_SYMBOLS[name]).toBeDefined()
    }
    // The addresses the lesson's tables give.
    expect([PIXEL_SYMBOLS.CLS, PIXEL_SYMBOLS.DRAW, PIXEL_SYMBOLS.COLLIDE, PIXEL_SYMBOLS.FONT]).toEqual([0xd000, 0xd005, 0xd006, 0xd007])
    expect([PIXEL_SYMBOLS.KEYS_LO, PIXEL_SYMBOLS.DELAY, PIXEL_SYMBOLS.SOUND, PIXEL_SYMBOLS.KEY]).toEqual([0xd008, 0xd00a, 0xd00b, 0xd010])
  })
})
