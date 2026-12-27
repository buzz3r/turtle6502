import { describe, expect, it } from 'vitest'
import { assembleProgram } from '../exercises/check'
import { breakpointAddresses, moveBreakpoints } from '../ui/breakpoints'
import { Machine } from './machine'

const SOURCE = `    ldx #0
loop:
    inx
    cpx #3
    bne loop
    brk`

async function load() {
  const program = await assembleProgram(SOURCE)
  expect(program.errors).toEqual([])
  const machine = new Machine()
  machine.load(program)
  return { machine, program }
}

describe('Machine.run with breakpoints', () => {
  it('stops before the instruction on a breakpoint line, and resuming gets past it', async () => {
    const { machine, program } = await load()
    const at = breakpointAddresses(program.addrToLine, new Set([3])) // inx
    expect(at.size).toBe(1)

    expect(machine.run({ cycles: 10_000 }, at)).toBe('break')
    expect(machine.currentLine).toBe(3)
    expect(machine.cpu.x).toBe(0)

    // Without resume it stays put; with resume it runs once round the loop.
    expect(machine.run({ cycles: 10_000 }, at)).toBe('break')
    expect(machine.cpu.x).toBe(0)
    expect(machine.run({ cycles: 10_000 }, at, true)).toBe('break')
    expect(machine.cpu.x).toBe(1)
    expect(machine.run({ cycles: 10_000 }, at, true)).toBe('break')
    expect(machine.run({ cycles: 10_000 }, at, true)).toBe('halt')
    expect(machine.cpu.x).toBe(3)
  })

  it('stops at a breakpoint on the first instruction of a fresh program', async () => {
    const { machine, program } = await load()
    expect(machine.run({ instructions: 5 }, breakpointAddresses(program.addrToLine, new Set([1])))).toBe('break')
    expect(machine.instructions).toBe(0)
  })

  it('counts instructions as a limit', async () => {
    const { machine } = await load()
    expect(machine.run({ instructions: 2 }, new Set())).toBe('limit')
    expect(machine.instructions).toBe(2)
  })

  it('ignores breakpoints on lines without an instruction', async () => {
    const { machine, program } = await load()
    expect(breakpointAddresses(program.addrToLine, new Set([2])).size).toBe(0)
    expect(machine.run({ cycles: 10_000 }, new Set())).toBe('halt')
  })
})

describe('moveBreakpoints', () => {
  const text = 'a\nb\nc\nd'

  it('shifts breakpoints below an inserted line', () => {
    expect(moveBreakpoints(new Set([1, 3]), text, 'a\nnew\nb\nc\nd')).toEqual(new Set([1, 4]))
  })

  it('keeps a breakpoint on a line split at its end', () => {
    expect(moveBreakpoints(new Set([2, 3]), text, 'a\nb\n\nc\nd')).toEqual(new Set([2, 4]))
  })

  it('keeps a breakpoint on a line being typed in', () => {
    expect(moveBreakpoints(new Set([2]), text, 'a\nbx\nc\nd')).toEqual(new Set([2]))
  })

  it('drops breakpoints on deleted lines and shifts those below up', () => {
    expect(moveBreakpoints(new Set([2, 3, 4]), text, 'a\nd')).toEqual(new Set([2]))
  })
})
