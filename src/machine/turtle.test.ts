import { describe, expect, it } from 'vitest'
import { runProgram } from '../exercises/check'
import { compareDrawings } from './compare'
import { CYCLES_PER_FRAME, TurtleChip } from './turtle'

const REG = { FORWARD: 0x00, BACK: 0x01, TURN: 0x02, PEN: 0x03, X_LO: 0x05, X_HI: 0x06, Y_POS: 0x07, HEADING: 0x08, STATUS: 0x09, KEY: 0x10, FRAME: 0x12 }

describe('TurtleChip', () => {
  it('starts in the middle, facing up, pen up', () => {
    const t = new TurtleChip()
    expect([t.x, t.y, t.heading, t.penDown]).toEqual([160, 100, 0, false])
    t.write(REG.FORWARD, 10)
    expect(t.y).toBe(90)
    expect(t.segments).toEqual([])
  })

  it('draws lines when the pen is down', () => {
    const t = new TurtleChip()
    t.write(REG.PEN, 1)
    t.write(REG.TURN, 64)
    t.write(REG.FORWARD, 30)
    expect(t.segments).toHaveLength(1)
    expect(Math.round(t.x)).toBe(190)
    expect(Math.round(t.y)).toBe(100)
  })

  it('wraps the heading around', () => {
    const t = new TurtleChip()
    t.write(REG.TURN, 200)
    t.write(REG.TURN, 100)
    expect(t.heading).toBe(44)
  })

  it('stops at the edge and reports it in STATUS bit 7', () => {
    const t = new TurtleChip()
    expect(t.read(REG.STATUS) & 0x80).toBe(0)
    t.write(REG.FORWARD, 255)
    expect(t.y).toBe(0)
    expect(t.x).toBe(160)
    expect(t.read(REG.STATUS) & 0x80).toBe(0x80)
    t.write(REG.FORWARD, 10) // can't go further
    expect(t.y).toBe(0)
  })

  it('keeps the direction when clipping diagonal moves', () => {
    const t = new TurtleChip()
    t.write(REG.HEADING, 32) // 45 degrees, up and right
    t.write(REG.FORWARD, 255)
    expect(t.y).toBe(0)
    expect(t.x).toBeCloseTo(260, 5)
  })

  it('uses two registers for X', () => {
    const t = new TurtleChip()
    t.write(REG.X_LO, 44)
    t.write(REG.X_HI, 1)
    expect(t.x).toBe(300)
    expect(t.read(REG.X_LO)).toBe(44)
    expect(t.read(REG.X_HI)).toBe(1)
    t.write(REG.X_HI, 5) // off-screen values are clamped
    expect(t.x).toBe(319)
  })

  it('clears KEY when it is read', () => {
    const t = new TurtleChip()
    t.key = 0x41
    expect(t.peek(REG.KEY)).toBe(0x41)
    expect(t.read(REG.KEY)).toBe(0x41)
    expect(t.read(REG.KEY)).toBe(0)
  })

  it('counts frames from CPU cycles', () => {
    const t = new TurtleChip()
    t.tick(CYCLES_PER_FRAME - 1)
    expect(t.read(REG.FRAME)).toBe(0)
    t.tick(1)
    expect(t.read(REG.FRAME)).toBe(1)
  })
})

describe('compareDrawings', () => {
  it('accepts the same shape drawn in a different way', () => {
    const a = runProgram('lda #1\nsta PEN\nlda #50\nsta FORWARD\nbrk').machine.turtle.segments
    const b = runProgram('lda #1\nsta PEN\nlda #25\nsta FORWARD\nsta FORWARD\nbrk').machine.turtle.segments
    expect(compareDrawings(a, b).match).toBe(true)
  })

  it('reports missing and extra pixels', () => {
    const a = runProgram('lda #1\nsta PEN\nlda #40\nsta FORWARD\nbrk').machine.turtle.segments
    const b = runProgram('lda #1\nsta PEN\nlda #50\nsta FORWARD\nbrk').machine.turtle.segments
    const diff = compareDrawings(a, b)
    expect(diff.match).toBe(false)
    expect(diff.missing).toBeGreaterThan(0)
    expect(diff.extra).toBe(0)
  })

  it('can require matching colors', () => {
    const a = runProgram('lda #1\nsta PEN\nlda #2\nsta COLOR\nlda #40\nsta FORWARD\nbrk').machine.turtle.segments
    const b = runProgram('lda #1\nsta PEN\nlda #40\nsta FORWARD\nbrk').machine.turtle.segments
    expect(compareDrawings(a, b).match).toBe(true)
    expect(compareDrawings(a, b, { matchColor: true }).match).toBe(false)
  })
})
