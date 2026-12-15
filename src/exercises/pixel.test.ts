import { beforeAll, describe, expect, it } from 'vitest'
import type { AsmResult } from '../cc65/program'
import { CYCLES_PER_FRAME } from '../machine/chip'
import { Machine } from '../machine/machine'
import { PIXEL_CHIP } from '../machine/pixel'
import { assembleProgram, checkExercise, goalOf, runExercise } from './check'
import { isSet } from './chips'
import { EXERCISES } from './exercises'

const find = (id: string) => EXERCISES.find((e) => e.id === id)!

/** The x of the leftmost lit pixel in a row of a screen copy, or -1. */
const firstLit = (screen: Uint8Array, y: number) => {
  for (let x = 0; x < 64; x++) if (isSet(screen, x, y)) return x
  return -1
}

describe('frame-limited exercises', () => {
  const ex = find('pixel-paddle')

  it('apply the scripted keys: → for 30 frames stops at the edge (56), then ← for 10 frames', async () => {
    expect(firstLit((await goalOf(ex)) as Uint8Array, 30)).toBe(46)
  })

  it("don't require the program to stop", async () => {
    const result = await checkExercise(ex, ex.solution!)
    expect(result.passed).toBe(true)
    expect(result.items[0].text).toBe('Ran for 120 frames.')
  })

  it('notice a paddle that moves at the wrong speed', async () => {
    const twice = ex.solution!.replaceAll('    dec px\n', '    dec px\n    dec px\n').replaceAll('    inc px\n', '    inc px\n    inc px\n')
    const result = await checkExercise(ex, twice)
    expect(result.passed).toBe(false)
    expect(result.items.find((i) => !i.ok)?.text).toMatch(/^The screen doesn't match yet/)
  })

  it('still fail a program that crashes', async () => {
    const result = await checkExercise(ex, '    .byte $02\n')
    expect(result.passed).toBe(false)
    expect(runExercise(ex, await assembleProgram('    .byte $02\n', PIXEL_CHIP)).machine.halted?.reason).toBe('illegal')
  })
})

describe('the catch-the-blocks game', () => {
  const ex = find('pixel-game')
  const ZP = { px: 0x10, bx: 0x11, score: 0x13, lives: 0x14 }
  let program: AsmResult
  beforeAll(async () => {
    program = await assembleProgram(ex.starter, PIXEL_CHIP)
  })

  function play(frames: number, steer: boolean) {
    const m = new Machine(PIXEL_CHIP)
    m.load(program)
    const start = m.cpu.cycles
    for (let f = 0; f < frames && !m.halted; f++) {
      if (steer) {
        // Keep the middle of the paddle (px + 4) under the middle of the block (bx + 2).
        const diff = m.ram[ZP.bx] + 2 - (m.ram[ZP.px] + 4)
        m.chip.setKey(4, diff < 0)
        m.chip.setKey(6, diff > 0)
      }
      m.runCycles(start + (f + 1) * CYCLES_PER_FRAME - m.cpu.cycles)
    }
    return m
  }

  it('scores when the paddle catches the blocks', () => {
    // The blocks speed up until even this player misses, so only check the score.
    const m = play(60 * 60, true)
    expect(m.halted).toBeNull()
    expect(m.ram[ZP.score]).toBeGreaterThan(10)
  })

  it('keeps all lives while every block is caught', () => {
    const m = play(60 * 10, true)
    expect(m.ram[ZP.score]).toBeGreaterThan(3)
    expect(m.ram[ZP.lives]).toBe(3)
  })

  it('ends after 3 misses and waits for space to start again', () => {
    const m = play(60 * 30, false)
    expect(m.ram[ZP.lives]).toBe(0)
    expect(m.ram[ZP.score]).toBe(0)
    m.chip.setKey(5, true)
    m.runCycles(CYCLES_PER_FRAME)
    expect(m.ram[ZP.lives]).toBe(3)
  })
})
