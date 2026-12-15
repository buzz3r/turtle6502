import type { AsmResult } from '../cc65/program'
import { CYCLES_PER_FRAME, type Chip, type ChipDef } from '../machine/chip'
import { Machine } from '../machine/machine'
import { TURTLE_CHIP, type TurtleChip } from '../machine/turtle'
import { chipOf } from './chips'
import type { Exercise } from './exercises'

export const CHECK_CYCLE_LIMIT = 5_000_000

/**
 * Assemble and link with ca65 + ld65, with the chip's symbols predefined.
 * The toolchain is loaded on first use, so it stays out of the main bundle.
 */
export async function assembleProgram(source: string, chip: ChipDef = TURTLE_CHIP): Promise<AsmResult> {
  const { assembleWithCa65 } = await import('../cc65/cc65')
  return assembleWithCa65(source, chip)
}

export interface RunResult<C extends Chip = TurtleChip> {
  program: AsmResult
  machine: Machine<C>
  /** It stopped by itself (BRK or the final RTS), not because of an error or a limit. */
  finished: boolean
}

/** Assemble and run a program headlessly on the Turtle Chip. */
export async function runProgram(source: string, cycleLimit = CHECK_CYCLE_LIMIT): Promise<RunResult> {
  return runAssembled(await assembleProgram(source), cycleLimit)
}

/** Run an assembled program headlessly, up to a cycle limit. */
export function runAssembled(program: AsmResult, cycleLimit?: number): RunResult
export function runAssembled<C extends Chip>(program: AsmResult, cycleLimit: number, chip: ChipDef<C>): RunResult<C>
export function runAssembled(program: AsmResult, cycleLimit = CHECK_CYCLE_LIMIT, chip: ChipDef = TURTLE_CHIP): RunResult<Chip> {
  const machine = new Machine(chip)
  machine.load(program)
  if (program.ok) machine.runCycles(cycleLimit)
  return { program, machine, finished: machine.halted !== null && machine.halted.reason !== 'illegal' }
}

/**
 * Run a program the way the exercise is graded: on its chip, either until it
 * stops by itself (up to the cycle limit) or, with `ex.frames`, for that many
 * frames with the exercise's scripted key presses.
 */
export function runExercise(ex: Exercise, program: AsmResult): RunResult<Chip> {
  const kind = chipOf(ex)
  if (!ex.frames) return runAssembled(program, CHECK_CYCLE_LIMIT, kind.def)
  const machine = new Machine(kind.def)
  machine.load(program)
  if (program.ok) {
    const events = [...(ex.input ?? [])].sort((a, b) => a.frame - b.frame)
    // The chip counts frames from the reset, so frame f starts f frames after it.
    const start = machine.cpu.cycles
    let next = 0
    for (let f = 0; f < ex.frames; f++) {
      for (; next < events.length && events[next].frame <= f; next++) {
        kind.press(machine, events[next].key, events[next].down)
      }
      if (!machine.runCycles(start + (f + 1) * CYCLES_PER_FRAME - machine.cpu.cycles)) break
    }
  }
  return { program, machine, finished: machine.halted !== null && machine.halted.reason !== 'illegal' }
}

const goalCache = new Map<string, Promise<unknown>>()

/** What the reference solution leaves behind on the exercise's chip; null without a solution. */
export function goalOf(ex: Exercise): Promise<unknown> {
  let goal = goalCache.get(ex.id)
  if (!goal) {
    const kind = chipOf(ex)
    const solution = ex.solution
    goal = solution
      ? assembleProgram(solution, kind.def).then((program) => kind.goalOf(runExercise(ex, program).machine))
      : Promise.resolve(null)
    // A failure (ca65 could not load) is not cached, so a later call tries again.
    goal.catch(() => goalCache.delete(ex.id))
    goalCache.set(ex.id, goal)
  }
  return goal
}

/** True if the goal shows something. */
export function goalShowsSomething(ex: Exercise, goal: unknown): boolean {
  return goal !== null && goal !== undefined && !chipOf(ex).isEmpty(goal)
}

/**
 * More interrupts per frame than this means a handler is being re-entered
 * straight away: it doesn't clear the flag that caused it.
 */
const MAX_INTERRUPTS_PER_FRAME = 20

function stuckInHandler(machine: Machine<Chip>): string | null {
  const frames = Math.max(1, machine.cpu.cycles / CYCLES_PER_FRAME)
  if (machine.interrupts <= MAX_INTERRUPTS_PER_FRAME * frames) return null
  return (
    `The interrupt handler ran ${machine.interrupts.toLocaleString('en')} times in ${Math.round(frames)} frame(s). ` +
    'Does it clear its event in IRQ_FLAGS (write a 1 to the flag) before RTI?'
  )
}

export interface CheckItem {
  ok: boolean
  text: string
}

export interface CheckResult {
  passed: boolean
  items: CheckItem[]
}

/** Assemble source code and check it. */
export async function checkExercise(ex: Exercise, source: string): Promise<CheckResult> {
  return checkProgram(ex, await assembleProgram(source, chipOf(ex).def))
}

/** Check an assembled program against the exercise's goal and rules. */
export async function checkProgram(ex: Exercise, assembled: AsmResult): Promise<CheckResult> {
  const items: CheckItem[] = []
  const done = () => ({ passed: items.every((i) => i.ok), items })
  const kind = chipOf(ex)
  const { program, machine, finished } = runExercise(ex, assembled)

  if (!program.ok) {
    items.push({ ok: false, text: `The program has ${program.errors.length} assembler error(s).` })
    return done()
  }
  const stuck = stuckInHandler(machine)
  if (stuck) {
    items.push({ ok: false, text: stuck })
    return done()
  }
  if (machine.halted?.reason === 'illegal') {
    items.push({ ok: false, text: machine.halted.message })
    return done()
  }
  if (ex.frames && !finished) {
    items.push({ ok: true, text: `Ran for ${ex.frames} frames.` })
  } else if (!finished) {
    items.push({
      ok: false,
      text: `The program did not finish within ${CHECK_CYCLE_LIMIT.toLocaleString('en')} cycles. Is there an endless loop?`,
    })
    return done()
  } else {
    items.push({ ok: true, text: `Finished after ${machine.cpu.cycles.toLocaleString('en')} cycles.` })
  }

  if (ex.solution) items.push(kind.compare(machine, await goalOf(ex), ex))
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
