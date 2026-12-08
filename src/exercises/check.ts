import { assemble, type AsmResult } from '../asm/assembler'
import { compareDrawings } from '../machine/compare'
import { Machine } from '../machine/machine'
import { PREDEFINED_SYMBOLS, type Segment } from '../machine/turtle'
import type { Exercise } from './exercises'

export const CHECK_CYCLE_LIMIT = 5_000_000

export function assembleProgram(source: string): AsmResult {
  return assemble(source, { predefined: PREDEFINED_SYMBOLS })
}

export interface RunResult {
  program: AsmResult
  machine: Machine
  finished: boolean
}

/** Assemble (with the built-in assembler) and run a program headlessly. */
export function runProgram(source: string, cycleLimit = CHECK_CYCLE_LIMIT): RunResult {
  return runAssembled(assembleProgram(source), cycleLimit)
}

/** Run an assembled program headlessly, up to a cycle limit. */
export function runAssembled(program: AsmResult, cycleLimit = CHECK_CYCLE_LIMIT): RunResult {
  const machine = new Machine()
  machine.load(program)
  if (program.ok) machine.runCycles(cycleLimit)
  return { program, machine, finished: machine.halted !== null && machine.halted.reason !== 'illegal' }
}

const goalCache = new Map<string, Segment[]>()

/** The drawing the reference solution produces. */
export function goalSegments(ex: Exercise): Segment[] {
  if (!ex.solution) return []
  let goal = goalCache.get(ex.id)
  if (!goal) {
    goal = runProgram(ex.solution).machine.turtle.segments
    goalCache.set(ex.id, goal)
  }
  return goal
}

export interface CheckItem {
  ok: boolean
  text: string
}

export interface CheckResult {
  passed: boolean
  items: CheckItem[]
}

/** Check source code, assembled with the built-in assembler. */
export function checkExercise(ex: Exercise, source: string): CheckResult {
  return checkProgram(ex, assembleProgram(source))
}

/** Check an assembled program, whichever assembler produced it. */
export function checkProgram(ex: Exercise, assembled: AsmResult): CheckResult {
  const items: CheckItem[] = []
  const done = () => ({ passed: items.every((i) => i.ok), items })
  const { program, machine, finished } = runAssembled(assembled)

  if (!program.ok) {
    items.push({ ok: false, text: `The program has ${program.errors.length} assembler error(s).` })
    return done()
  }
  if (!finished) {
    items.push({
      ok: false,
      text: machine.halted
        ? machine.halted.message
        : `The program did not finish within ${CHECK_CYCLE_LIMIT.toLocaleString('en')} cycles. Is there an endless loop?`,
    })
    return done()
  }
  items.push({ ok: true, text: `Finished after ${machine.cpu.cycles.toLocaleString('en')} cycles.` })

  if (ex.solution) {
    const diff = compareDrawings(machine.turtle.segments, goalSegments(ex), { matchColor: ex.matchColor })
    if (diff.match) items.push({ ok: true, text: 'The drawing matches the goal.' })
    else {
      const parts: string[] = []
      if (diff.missing) parts.push(`${diff.missing} goal pixel(s) not drawn`)
      if (diff.extra) parts.push(`${diff.extra} pixel(s) drawn outside the goal`)
      items.push({ ok: false, text: `The drawing doesn't match yet: ${parts.join(', ')}.` })
    }
  }
  if (ex.maxBytes !== undefined) {
    items.push({
      ok: program.size <= ex.maxBytes,
      text: `Program size: ${program.size} bytes (limit ${ex.maxBytes}).`,
    })
  }
  if (ex.maxCycles !== undefined) {
    items.push({
      ok: machine.cpu.cycles <= ex.maxCycles,
      text: `Cycles: ${machine.cpu.cycles} (limit ${ex.maxCycles}).`,
    })
  }
  for (const rule of ex.rules ?? []) {
    const failure = rule.check({ program, machine })
    items.push({ ok: failure === null, text: failure ?? rule.description })
  }
  return done()
}
