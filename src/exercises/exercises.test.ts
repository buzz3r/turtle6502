import { describe, expect, it } from 'vitest'
import { assembleProgram, checkExercise, goalOf, goalShowsSomething, runProgram } from './check'
import { CHIPS, chipOf } from './chips'
import { EXERCISES, type Exercise } from './exercises'
import { findLesson } from '../lessons/lessons'
import { TURTLE_CHIP, type Segment } from '../machine/turtle'
import { VIEWS } from '../ui/chipViews'

describe('exercises', () => {
  it('have unique ids', () => {
    const ids = EXERCISES.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('link only to lessons that exist', () => {
    const missing = EXERCISES.filter((e) => e.lessonId && !findLesson(e.lessonId)).map((e) => e.id)
    expect(missing).toEqual([])
  })

  it('run on the Turtle Chip unless they name another chip', () => {
    expect(chipOf({}).def).toBe(TURTLE_CHIP)
    for (const ex of EXERCISES) {
      expect(CHIPS[ex.chip ?? 'turtle']).toBeDefined()
      expect(VIEWS[ex.chip ?? 'turtle']).toBeDefined()
    }
  })

  for (const ex of EXERCISES) {
    describe(ex.id, () => {
      const chip = chipOf(ex).def
      if (ex.starterError) {
        it('starter code fails to assemble as intended', async () => {
          const { errors } = await assembleProgram(ex.starter, chip)
          expect(errors.length).toBeGreaterThan(0)
          expect(errors[0].message).toMatch(ex.starterError!)
        })
      } else {
        it('starter code assembles', async () => {
          expect((await assembleProgram(ex.starter, chip)).errors).toEqual([])
        })
      }

      if (!ex.solution) return

      it('solution passes every check', async () => {
        const result = await checkExercise(ex, ex.solution!)
        expect(result.items.filter((i) => !i.ok)).toEqual([])
        expect(result.passed).toBe(true)
      })

      it('solution draws something', async () => {
        expect(goalShowsSomething(ex, await goalOf(ex))).toBe(true)
      })

      it('starter code does not pass yet', async () => {
        expect((await checkExercise(ex, ex.starter)).passed).toBe(false)
      })
    })
  }

  it('reports endless loops', async () => {
    const result = await checkExercise(EXERCISES[0], 'loop: jmp loop')
    expect(result.passed).toBe(false)
    expect(result.items[0].text).toMatch(/endless loop/)
  })

  it('polygons: rejects a loop that reloads registers every round', async () => {
    const ex = EXERCISES.find((e) => e.id === 'polygons')!
    const withPolygon = (body: string) => ex.solution!.replace(/polygon:\n[\s\S]*$/, `polygon:\n${body}`)
    const reloading = withPolygon(
      '    sty $11\n@loop:\n    lda side\n    sta FORWARD\n    lda $11\n    sta TURN\n    dex\n    bne @loop\n    rts\n',
    )
    const keepsRegisters = withPolygon(
      '    lda side\nloop:\n    sta FORWARD\n    sty TURN\n    dex\n    bne loop\n    rts\n',
    )
    const failed = (await checkExercise(ex, reloading)).items.filter((i) => !i.ok)
    expect(failed.map((i) => i.text)).toEqual([expect.stringMatching(/Cycles: \d+ \(limit 280\)/)])
    expect((await checkExercise(ex, keepsRegisters)).passed).toBe(true)
  })

  it('doubling-16: posts at 9 … 288, and only shifting the low byte puts the last one at 32', async () => {
    const ex = EXERCISES.find((e) => e.id === 'doubling-16')!
    const postsAt = async (source: string) => (await runProgram(source)).machine.chip.segments.map((s) => s.x1)
    expect(await postsAt(ex.solution!)).toEqual([9, 18, 36, 72, 144, 288])

    const lowByteOnly = ex.solution!.replace(/\n\s*rol posx\+1.*/, '')
    expect(await postsAt(lowByteOnly)).toEqual([9, 18, 36, 72, 144, 32])
    expect((await checkExercise(ex, lowByteOnly)).passed).toBe(false)
  })

  describe('interrupt-driven exercises', () => {
    // The handler draws one step of a circle per frame and counts the frames.
    // The main program waits for 64 frames, then stops like any other exercise.
    const circle = `
frames = $10

    lda #1
    sta PEN
    sei
    lda #<handler
    sta IRQ_VECTOR
    lda #>handler
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME
    sta IRQ_ENABLE
    cli
wait:
    lda frames
    cmp #64
    bne wait
    sei
    brk

handler:
    pha
    lda #3
    sta FORWARD
    lda #4
    sta TURN
    inc frames
    lda #IRQ_FRAME
    sta IRQ_FLAGS   ; acknowledge
    pla
    rti
`
    const ex: Exercise = {
      id: 'test-circle',
      lesson: '',
      title: '',
      learn: '',
      description: '',
      starter: '',
      solution: circle,
    }

    it('grades a program that ends itself after counting frames', async () => {
      const result = await checkExercise(ex, circle)
      expect(result.passed).toBe(true)
      expect(result.items[0].text).toMatch(/^Finished after/)
      expect((await goalOf(ex)) as Segment[]).toHaveLength(64)
    })

    it('explains a handler that never clears its flag', async () => {
      const forgetful = circle.replace('    sta IRQ_FLAGS   ; acknowledge\n', '')
      const result = await checkExercise(ex, forgetful)
      expect(result.passed).toBe(false)
      expect(result.items[0].text).toMatch(/handler ran [\d,]+ times .* clear its event in IRQ_FLAGS/)
    })

    it('still asks a program that never stops to finish', async () => {
      const endless = circle.replace('    sei\n    brk\n', '    jmp wait\n')
      expect((await checkExercise(ex, endless)).items[0].text).toMatch(/did not finish/)
    })

    it('explains an interrupt with no handler set', async () => {
      const result = await checkExercise(ex, '    lda #IRQ_FRAME\n    sta IRQ_ENABLE\n    cli\nidle: jmp idle\n')
      expect(result.items[0].text).toMatch(/vector at \$FFFE is empty/)
    })

    it('stuck-in-handler: each of the two bugs has its own symptom', async () => {
      const stuck = EXERCISES.find((e) => e.id === 'stuck-in-handler')!
      expect((await checkExercise(stuck, stuck.starter)).items[0].text).toMatch(/clear its event in IRQ_FLAGS/)
      // Acknowledged, but X still not saved: it finishes with a wrong drawing.
      const ackOnly = stuck.starter.replace(
        '    stx color\n    rti',
        '    stx color\n    lda #IRQ_FRAME\n    sta IRQ_FLAGS\n    rti',
      )
      const result = await checkExercise(stuck, ackOnly)
      expect(result.items[0].text).toMatch(/^Finished/)
      expect(result.items[1].text).toMatch(/drawing doesn't match/)
    })

    it('pass-it-on: a handler that ends with RTI instead of passing it on leaves the event unacknowledged', async () => {
      const pass = EXERCISES.find((e) => e.id === 'pass-it-on')!
      const selfish = pass.solution!.replace('    jmp (old_vector)', '    rti')
      expect((await checkExercise(pass, selfish)).items[0].text).toMatch(/clear its event in IRQ_FLAGS/)
    })

    it('tick-tock: a timer that is not restarted gives one tick and never finishes', async () => {
      const tick = EXERCISES.find((e) => e.id === 'tick-tock')!
      const once = tick.solution!.replace('    lda #15\n    sta TIMER\n    lda #IRQ_TIMER\n    sta IRQ_FLAGS', '    lda #IRQ_TIMER\n    sta IRQ_FLAGS')
      expect((await checkExercise(tick, once)).items[0].text).toMatch(/did not finish/)
    })
  })

  describe('bits and division exercises', () => {
    const find = (id: string) => EXERCISES.find((e) => e.id === id)!
    /** The lengths of the lines a program draws. */
    const lengths = async (source: string) =>
      (await runProgram(source)).machine.chip.segments.map((s) => Math.round(Math.hypot(s.x2 - s.x1, s.y2 - s.y1)))

    it('dashes: 24 pieces, half of them drawn', async () => {
      expect(await lengths(find('dashes').solution!)).toEqual(Array(12).fill(10))
    })

    it('snap: the posts stand in the middle of their cells', async () => {
      const { machine } = await runProgram(find('snap').solution!)
      expect(machine.chip.segments.map((s) => s.x1)).toEqual([40, 72, 104, 136, 200, 232])
    })

    it('read-the-bits: tall posts for the 1 bits of %10110010', async () => {
      expect(await lengths(find('read-the-bits').solution!)).toEqual([40, 16, 40, 40, 16, 16, 40, 16])
    })

    it('digits: 173 gives posts of 30, 70 and 10, drawn right to left', async () => {
      expect(await lengths(find('digits').solution!)).toEqual([30, 70, 10])
    })

    it('bcd-score: 179 in decimal; binary addition or a missing CLD fails', async () => {
      const ex = find('bcd-score')
      expect(await lengths(ex.solution!)).toEqual([10, 70, 90]) // the leading 0 draws nothing
      const binary = ex.solution!.replace('    sed             ; decimal mode on\n', '')
      const stayDecimal = ex.solution!.replace('    cld             ; and off again\n', '')
      expect(binary).not.toBe(ex.solution)
      expect(stayDecimal).not.toBe(ex.solution)
      expect(await lengths(binary)).toEqual([10, 130])
      expect((await checkExercise(ex, binary)).passed).toBe(false)
      expect((await checkExercise(ex, stayDecimal)).passed).toBe(false)
    })
  })

  it('reports byte limits', async () => {
    const ex = EXERCISES.find((e) => e.id === 'loop-square')!
    const unrolled = `lda #1\nsta PEN\n${'lda #60\nsta FORWARD\nlda #64\nsta TURN\n'.repeat(4)}brk`
    const result = await checkExercise(ex, unrolled)
    expect(result.passed).toBe(false)
    expect(result.items.find((i) => !i.ok)?.text).toMatch(/Program size: \d+ bytes \(limit 24\)/)
  })
})
