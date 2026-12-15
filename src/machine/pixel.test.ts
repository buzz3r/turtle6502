import { describe, expect, it } from 'vitest'
import { assembleProgram } from '../exercises/check'
import { CYCLES_PER_FRAME } from './chip'
import { Machine } from './machine'
import { FONT_DATA, PIXEL_CHIP, PIXEL_IRQ, PIXEL_SYMBOLS, SCREEN, type PixelChip } from './pixel'

const S = PIXEL_SYMBOLS

async function machine(source = 'brk') {
  const m = new Machine(PIXEL_CHIP)
  m.load(await assembleProgram(source, PIXEL_CHIP))
  return m
}

/** The screen as text, one line per row, '#' for a lit pixel; only the given rows and columns. */
function rows(chip: PixelChip, y0: number, y1: number, x0 = 0, x1 = 63) {
  const out: string[] = []
  for (let y = y0; y <= y1; y++) {
    let line = ''
    for (let x = x0; x <= x1; x++) line += chip.pixel(x, y) ? '#' : '.'
    out.push(line)
  }
  return out
}

/** Point the sprite at `addr` and draw `n` rows at (x, y). */
function draw(m: Machine<PixelChip>, x: number, y: number, addr: number, n: number) {
  m.write(S.SPR_X, x)
  m.write(S.SPR_Y, y)
  m.write(S.SPR_LO, addr & 0xff)
  m.write(S.SPR_HI, addr >> 8)
  m.write(S.DRAW, n)
}

describe('Pixel Chip', () => {
  it('puts the font into RAM and clears the screen on reset', async () => {
    const m = await machine()
    m.ram[SCREEN + 5] = 0xff
    m.reset()
    expect(m.ram[SCREEN + 5]).toBe(0)
    expect([...m.ram.slice(FONT_DATA, FONT_DATA + 5)]).toEqual([0xf0, 0x90, 0x90, 0x90, 0xf0])
  })

  it('draws a sprite with XOR, across a byte boundary, and reports collisions', async () => {
    const m = await machine()
    m.ram.set([0b11000011, 0b00111100], 0x1000)
    draw(m, 4, 1, 0x1000, 2)
    expect(rows(m.chip, 1, 2, 0, 15)).toEqual(['....##....##....', '......####......'])
    expect(m.peek(S.COLLIDE)).toBe(0)
    // Drawing it again erases it and counts as a collision.
    draw(m, 4, 1, 0x1000, 2)
    expect(rows(m.chip, 1, 2, 0, 15)).toEqual(['................', '................'])
    expect(m.peek(S.COLLIDE)).toBe(1)
  })

  it('cuts off pixels past the right and bottom edges, and wraps the start position', async () => {
    const m = await machine()
    m.ram.set([0xff, 0xff, 0xff], 0x1000)
    draw(m, 60, 30, 0x1000, 3)
    expect(rows(m.chip, 30, 31, 56, 63)).toEqual(['....####', '....####'])
    expect(rows(m.chip, 0, 0, 0, 7)).toEqual(['........']) // nothing wrapped to the top or left
    m.write(S.CLS, 0)
    draw(m, 64 + 2, 32 + 1, 0x1000, 1) // starts at (2, 1)
    expect(rows(m.chip, 1, 1, 0, 11)).toEqual(['..########..'])
  })

  it('points the sprite at a hex digit with FONT', async () => {
    const m = await machine()
    m.write(S.FONT, 0x0c)
    expect(m.peek(S.SPR_LO) | (m.peek(S.SPR_HI) << 8)).toBe(FONT_DATA + 12 * 5)
    m.write(S.SPR_X, 0)
    m.write(S.SPR_Y, 0)
    m.write(S.DRAW, 5)
    expect(rows(m.chip, 0, 4, 0, 4)).toEqual(['####.', '#....', '#....', '#....', '####.'])
  })

  it('keeps the keys held in KEYS_LO/KEYS_HI and the last key pressed in KEY', async () => {
    const m = await machine()
    m.chip.setKey(4, true)
    m.chip.setKey(0xb, true)
    expect(m.peek(S.KEYS_LO)).toBe(0x10)
    expect(m.peek(S.KEYS_HI)).toBe(0x08)
    expect(m.read(S.KEY)).toBe(0x8b)
    expect(m.read(S.KEY)).toBe(0) // cleared by reading
    m.chip.setKey(4, false)
    expect(m.peek(S.KEYS_LO)).toBe(0)
    expect(m.chip.irqFlags & PIXEL_IRQ.IRQ_KEY).toBeTruthy()
  })

  it('counts DELAY and SOUND down once per frame; DELAY reaching 0 flags IRQ_TIMER', async () => {
    const m = await machine('loop: jmp loop')
    m.write(S.DELAY, 2)
    m.write(S.SOUND, 3)
    m.runCycles(CYCLES_PER_FRAME + 10)
    expect([m.peek(S.DELAY), m.peek(S.SOUND)]).toEqual([1, 2])
    expect(m.chip.irqFlags & PIXEL_IRQ.IRQ_TIMER).toBe(0)
    m.runCycles(CYCLES_PER_FRAME)
    expect(m.peek(S.DELAY)).toBe(0)
    expect(m.chip.irqFlags & PIXEL_IRQ.IRQ_TIMER).toBeTruthy()
    m.runCycles(2 * CYCLES_PER_FRAME)
    expect([m.peek(S.DELAY), m.peek(S.SOUND)]).toEqual([0, 0])
  })

  it('lets programs draw and read the screen with plain stores', async () => {
    const m = await machine('lda #$81\nsta SCREEN+8\nlda #<FONT_DATA\nsta SPR_LO\nlda #>FONT_DATA\nsta SPR_HI\nlda #5\nsta DRAW\nbrk')
    m.runCycles(1000)
    // Row 1 was #......# ($81); the glyph's row #..#.... XORs its left pixel off.
    expect(rows(m.chip, 0, 1, 0, 7)).toEqual(['####....', '...#...#'])
    expect(m.peek(S.COLLIDE)).toBe(1)
  })
})
