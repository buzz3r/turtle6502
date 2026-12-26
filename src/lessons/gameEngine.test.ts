import { describe, expect, it } from 'vitest'
import { assembleProgram, checkExercise, runExercise } from '../exercises/check'
import { EXERCISES } from '../exercises/exercises'
import { Machine } from '../machine/machine'
import { PIXEL_CHIP, PIXEL_H, PIXEL_W, type PixelChip } from '../machine/pixel'
import { simulateJump } from './jump'
import { findLesson } from './lessons'

const find = (id: string) => EXERCISES.find((e) => e.id === id)!

/** Run an exercise's program the way the check does, on the Pixel Chip. */
async function screenOf(id: string, source = find(id).solution!) {
  const program = await assembleProgram(source, PIXEL_CHIP)
  expect(program.errors).toEqual([])
  return runExercise(find(id), program).machine.chip as PixelChip
}

/** The lit pixels, as "x,y". */
const lit = (chip: PixelChip) => {
  const out: string[] = []
  for (let y = 0; y < PIXEL_H; y++) for (let x = 0; x < PIXEL_W; x++) if (chip.pixel(x, y)) out.push(`${x},${y}`)
  return out
}

/** For a graph with one lit pixel per column: the y of each column, or -1. */
const graph = (chip: PixelChip) =>
  Array.from({ length: PIXEL_W }, (_, x) => {
    for (let y = 0; y < PIXEL_H; y++) if (chip.pixel(x, y)) return y
    return -1
  })

/** Run a snippet on the Pixel Chip until BRK. */
async function run(source: string) {
  const program = await assembleProgram(source, PIXEL_CHIP)
  expect(program.errors).toEqual([])
  const m = new Machine(PIXEL_CHIP)
  m.load(program)
  m.runCycles(100_000)
  expect(m.halted?.reason).toBe('brk')
  return m
}

describe('the game engine lessons', () => {
  it('form one topic, in reading order, each with exercises', () => {
    expect(['frame-loop', 'fixed-point', 'collision'].map((id) => findLesson(id)?.topic)).toEqual(Array(3).fill('Game engine'))
  })
})

describe('The frame loop', () => {
  it('jump_engine finds the table after the JSR, and the routine returns to the caller of the caller', async () => {
    const m = await run(`
ptr = $00
vec = $02
    lda #2
    jsr dispatch
    lda #$AA        ; back here after the routine's RTS
    sta $10
    brk

dispatch:
    jsr jump_engine
    .word zero, one, two

zero: lda #0
    sta $11
    rts
one: lda #1
    sta $11
    rts
two: lda #2
    sta $11
    rts

jump_engine:
    asl
    tay
    pla
    sta ptr
    pla
    sta ptr+1
    iny
    lda (ptr),y
    sta vec
    iny
    lda (ptr),y
    sta vec+1
    jmp (vec)
`)
    expect([m.peek(0x11), m.peek(0x10)]).toEqual([2, 0xaa])
  })

  it('frame-interrupt: the ball bounces off the edges, one step per frame', async () => {
    // Simulate the bounce from (5, 3), moving +1/+1: where the ball is after each frame.
    const path: string[] = []
    let [x, y, dx, dy] = [5, 3, 1, 1]
    for (let f = 0; f < 110; f++) {
      x += dx
      if (x === 0 || x === 60) dx = -dx
      y += dy
      if (y === 0 || y === 28) dy = -dy
      path.push(`${x},${y}`)
    }
    const pixels = lit(await screenOf('frame-interrupt')).map((p) => p.split(',').map(Number))
    expect(pixels).toHaveLength(12) // one ball: 2 + 4 + 4 + 2 pixels
    const left = Math.min(...pixels.map(([px]) => px))
    const top = Math.min(...pixels.map(([, py]) => py))
    // After about 100 frames (the first interrupt comes a frame after the start),
    // by which time it has turned at the right, bottom and top edges.
    const frame = path.indexOf(`${left},${top}`)
    expect(frame).toBeGreaterThanOrEqual(97)
    expect(frame).toBeLessThanOrEqual(100)
  })

  it('new-presses: one step per press, and both keys of the same frame count', async () => {
    const chip = await screenOf('new-presses')
    const want = [[4, 28], [6, 28], [6, 26], [6, 24], [8, 24], [8, 22], [10, 22], [12, 22]]
    expect(lit(chip).sort()).toEqual(want.map(([x, y]) => `${x},${y}`).sort())
  })

  it('new-presses: reading KEY instead misses one of two keys pressed together', async () => {
    const ex = find('new-presses')
    const withKey = ex.solution!.replace(
      /    lda KEYS_LO\n    sta keys\n[\s\S]*?    sta old\n/,
      `    lda KEY
    beq @none
    and #$0F
    tax
    lda #0
    sec
@bit:
    rol a
    dex
    bpl @bit
@none:
    sta new
`,
    )
    expect(withKey).not.toBe(ex.solution)
    expect((await checkExercise(ex, withKey)).passed).toBe(false)
  })
})

describe('Fixed-point motion', () => {
  it('fall-graph: curves while speeding up, then falls 1 pixel per frame, and stays on the screen', async () => {
    const ys = graph(await screenOf('fall-graph')).slice(0, 40)
    expect(ys.every((y) => y >= 0)).toBe(true)
    const steps = ys.slice(1).map((y, i) => y - ys[i])
    expect(steps.slice(0, 8).filter((s) => s > 0).length).toBeLessThan(4) // slow at first
    expect(steps.slice(20)).toEqual(Array(steps.length - 20).fill(1)) // then the top speed
    expect(ys[39]).toBe(30)
  })

  it('variable-jump: the widget computes the same arcs as the 6502 solution', async () => {
    const ys = graph(await screenOf('variable-jump'))
    const heights = ys.map((y) => 28 - y)
    // Split into jumps: each one from the last frame on the ground to the landing.
    const jumps: number[][] = []
    let current: number[] | null = null
    for (let t = 1; t < heights.length; t++) {
      if (!current && heights[t] > 0 && heights[t - 1] === 0) current = [0]
      if (current) {
        current.push(heights[t])
        if (heights[t] === 0) {
          jumps.push(current)
          current = null
        }
      }
    }
    const params = { start: -320, holdGravity: 0x10, fallGravity: 0x30 }
    expect(jumps).toEqual([
      simulateJump({ ...params, holdFrames: 26 }),
      simulateJump({ ...params, holdFrames: 3 }),
    ])
    expect(Math.max(...jumps[0])).toBeGreaterThan(Math.max(...jumps[1]) + 4)
  })

  it('sign extension adds a negative 16-bit speed to a 24-bit position', async () => {
    const m = await run(`
y_frac = $10
y_lo   = $11
y_hi   = $12
v_frac = $13
v      = $14
    lda #$00        ; position $010010.00: just past a 256-pixel boundary
    sta y_frac
    lda #$10
    sta y_lo
    lda #$01
    sta y_hi
    lda #$C0        ; speed -$20.40 = $DFC0
    sta v_frac
    lda #$DF
    sta v

    ldy #0
    lda v
    bpl @add
    dey
@add:
    clc
    lda y_frac
    adc v_frac
    sta y_frac
    lda y_lo
    adc v
    sta y_lo
    tya
    adc y_hi
    sta y_hi
    brk
`)
    // $0110.00 - $20.40 = $00EF.C0
    expect([m.peek(0x12), m.peek(0x11), m.peek(0x10)]).toEqual([0x00, 0xef, 0xc0])
  })
})

describe('Collision', () => {
  it('box-overlap: the answers read 0 1 0 1 1 1', async () => {
    const chip = await screenOf('box-overlap')
    // The glyph of 1 has its top pixel at column 2 of 4 (%0010); 0 has %1111.
    const digits = [1, 2, 3, 4, 5, 6].map((n) => {
      const x = n * 8 - 4
      return chip.pixel(x, 13) ? 0 : chip.pixel(x + 2, 13) ? 1 : -1
    })
    expect(digits).toEqual([0, 1, 0, 1, 1, 1])
  })

  it('box-overlap: checking only x or only "a corner inside" fails', async () => {
    const ex = find('box-overlap')
    const xOnly = ex.solution!.replace('    lda #2          ; two axes: x, then y', '    lda #1')
    expect(xOnly).not.toBe(ex.solution)
    expect((await checkExercise(ex, xOnly)).passed).toBe(false)
  })

  it('land-on-tiles: each ball stands on the tile under one of its feet', async () => {
    const chip = await screenOf('land-on-tiles')
    // Ball x → the y of its top row: on top of row 2 (y 16), row 3 (24) or row 1 (8), 4 pixels high.
    const landed = { 10: 12, 22: 12, 38: 4, 44: 4, 58: 20 }
    for (const [x, y] of Object.entries(landed)) {
      // Top row %0110: pixels x+1 and x+2. The row above is empty, the bottom row sits on the tile.
      expect([chip.pixel(+x + 1, y), chip.pixel(+x + 1, y - 1), chip.pixel(+x + 1, y + 3)]).toEqual([true, false, true])
    }
  })

  it('looks up 16 x 16 blocks with four LSR and AND #%11110000', async () => {
    // A map of 16 per row; mark the block at column 5, row 3 and look up a pixel inside it.
    const m = await run(`
col = $10
    ldx #5*16+9     ; x = 89: column 5
    ldy #3*16+2     ; y = 50: row 3
    txa
    lsr
    lsr
    lsr
    lsr
    sta col
    tya
    and #%11110000
    clc
    adc col
    tax
    lda map,x
    sta $11
    brk
map: .res 3*16+5
     .byte $42
`)
    expect(m.peek(0x11)).toBe(0x42)
  })
})
