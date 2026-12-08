import { describe, expect, it } from 'vitest'
import { assembleProgram, checkExercise, goalSegments } from './check'
import { EXERCISES } from './exercises'
import { findLesson } from '../lessons/lessons'

describe('exercises', () => {
  it('have unique ids', () => {
    const ids = EXERCISES.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('link only to lessons that exist', () => {
    const missing = EXERCISES.filter((e) => e.lessonId && !findLesson(e.lessonId)).map((e) => e.id)
    expect(missing).toEqual([])
  })

  for (const ex of EXERCISES) {
    describe(ex.id, () => {
      if (ex.starterError) {
        it('starter code fails to assemble as intended', () => {
          const errors = assembleProgram(ex.starter).errors
          expect(errors.length).toBeGreaterThan(0)
          expect(errors[0].message).toMatch(ex.starterError!)
        })
      } else {
        it('starter code assembles', () => {
          expect(assembleProgram(ex.starter).errors).toEqual([])
        })
      }

      if (!ex.solution) return

      it('solution passes every check', () => {
        const result = checkExercise(ex, ex.solution!)
        expect(result.items.filter((i) => !i.ok)).toEqual([])
        expect(result.passed).toBe(true)
      })

      it('solution draws something', () => {
        expect(goalSegments(ex).length).toBeGreaterThan(0)
      })

      it('starter code does not pass yet', () => {
        expect(checkExercise(ex, ex.starter).passed).toBe(false)
      })
    })
  }

  it('reports endless loops', () => {
    const result = checkExercise(EXERCISES[0], 'loop: jmp loop')
    expect(result.passed).toBe(false)
    expect(result.items[0].text).toMatch(/endless loop/)
  })

  it('polygons: rejects a loop that reloads registers every round', () => {
    const ex = EXERCISES.find((e) => e.id === 'polygons')!
    const withPolygon = (body: string) => ex.solution!.replace(/polygon:\n[\s\S]*$/, `polygon:\n${body}`)
    const reloading = withPolygon(
      '    sty $11\n@loop:\n    lda side\n    sta FORWARD\n    lda $11\n    sta TURN\n    dex\n    bne @loop\n    rts\n',
    )
    const keepsRegisters = withPolygon(
      '    lda side\nloop:\n    sta FORWARD\n    sty TURN\n    dex\n    bne loop\n    rts\n',
    )
    const failed = checkExercise(ex, reloading).items.filter((i) => !i.ok)
    expect(failed.map((i) => i.text)).toEqual([expect.stringMatching(/Cycles: \d+ \(limit 280\)/)])
    expect(checkExercise(ex, keepsRegisters).passed).toBe(true)
  })

  it('reports byte limits', () => {
    const ex = EXERCISES.find((e) => e.id === 'loop-square')!
    const unrolled = `lda #1\nsta PEN\n${'lda #60\nsta FORWARD\nlda #64\nsta TURN\n'.repeat(4)}brk`
    const result = checkExercise(ex, unrolled)
    expect(result.passed).toBe(false)
    expect(result.items.find((i) => !i.ok)?.text).toMatch(/Program size: \d+ bytes \(limit 24\)/)
  })
})
