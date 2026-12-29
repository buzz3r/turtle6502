import { beforeAll, describe, expect, it } from 'vitest'
import type { AsmResult } from '../cc65/program'
import { CYCLES_PER_FRAME } from '../machine/chip'
import { Machine } from '../machine/machine'
import { PIXEL_CHIP, type PixelChip } from '../machine/pixel'
import { assembleProgram, checkExercise, goalOf, runExercise } from './check'
import { isSet } from './chips'
import { EXERCISES } from './exercises'

const find = (id: string) => EXERCISES.find((e) => e.id === id)!

/** The x of the leftmost lit pixel in a row of a screen copy, or -1. */
const firstLit = (screen: Uint8Array, y: number) => {
  for (let x = 0; x < 64; x++) if (isSet(screen, x, y)) return x
  return -1
}

describe('pixel-score-update', () => {
  const ex = find('pixel-score-update')
  const solution = ex.solution!
  const without = (line: string) => {
    expect(solution).toContain(line + '\n')
    return solution.replace(line + '\n', '')
  }

  it('fails without erasing the old score first', async () => {
    const noErase = without('    jsr draw_score  ; draw the old score again: erases it')
    expect((await checkExercise(ex, noErase)).passed).toBe(false)
  })

  it('fails when adding in binary: $39 + 1 shows 3A', async () => {
    const binary = without('    sed             ; decimal mode on')
    expect((await checkExercise(ex, binary)).passed).toBe(false)
  })

  it('fails when decimal mode stays on', async () => {
    const result = await checkExercise(ex, without('    cld             ; and off again'))
    expect(result.passed).toBe(false)
    expect(result.items.find((i) => !i.ok)?.text).toMatch(/CLD/)
  })
})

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

describe('state machine exercises', () => {
  const run = async (id: string, source: string) => {
    const ex = find(id)
    return runExercise(ex, await assembleProgram(source, PIXEL_CHIP)).machine as Machine<PixelChip>
  }

  it('pixel-jump: keys pressed in the air are ignored, and the run ends during the second jump', async () => {
    const ex = find('pixel-jump')
    const m = await run('pixel-jump', ex.solution!)
    const [px, py, state] = [m.ram[0x10], m.ram[0x11], m.ram[0x12]]
    expect(px).toBe(20 + 10 - 4) // → for 10 frames, ← for 4 after landing; ← in the air did nothing
    expect(py).toBeLessThan(26)
    expect(state).not.toBe(0)
  })

  it('pixel-jump: a fall that never lands fails', async () => {
    const ex = find('pixel-jump')
    const noLanding = ex.solution!.replace('    lda #STAND      ; landed: stand from the next frame on\n    sta state\n', '')
    expect(noLanding).not.toBe(ex.solution)
    expect((await checkExercise(ex, noLanding)).passed).toBe(false)
  })

  it('pixel-rain: drops fall in their own columns, and the empty slots stay empty', async () => {
    const ex = find('pixel-rain')
    const m = await run('pixel-rain', ex.solution!)
    expect(m.halted).toBeNull()
    const screen = m.chip.screen()
    const litColumns = new Set<number>()
    for (let y = 0; y < 29; y++) for (let x = 0; x < 64; x++) if (isSet(screen, x, y)) litColumns.add(x)
    expect(litColumns.size).toBeGreaterThan(0)
    for (const x of litColumns) expect([4, 12, 20, 36, 44, 60]).toContain(x)
  })

  it('pixel-rain: a dispatch that uses X for the table fails', async () => {
    const ex = find('pixel-rain')
    const clobbers = ex.solution!
      .replace('    tay             ; Y for the table: X stays the drop\'s number\n', '    tax\n')
      .replace('    lda handlers+1,y\n', '    lda handlers+1,x\n')
      .replace('    lda handlers,y\n', '    lda handlers,x\n')
    expect((await checkExercise(ex, clobbers)).passed).toBe(false)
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

  /** The score, kept in BCD, as a number; fails if a half isn't a decimal digit. */
  function score(m: { ram: Uint8Array }) {
    const bcd = m.ram[ZP.score]
    expect(bcd >> 4).toBeLessThan(10)
    expect(bcd & 0x0f).toBeLessThan(10)
    return (bcd >> 4) * 10 + (bcd & 0x0f)
  }

  it('scores when the paddle catches the blocks, counting in decimal', () => {
    // The blocks speed up until even this player misses, so only check the score.
    const m = play(60 * 60, true)
    expect(m.halted).toBeNull()
    expect(score(m)).toBeGreaterThan(10)
  })

  it('keeps all lives while every block is caught', () => {
    const m = play(60 * 10, true)
    expect(score(m)).toBeGreaterThan(3)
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
