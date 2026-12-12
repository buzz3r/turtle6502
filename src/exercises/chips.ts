// The chips an exercise can run on, and how each one turns a run into a goal
// and compares a run with it. The UI side lives in src/ui/chipViews.tsx.

import type { Chip, ChipDef } from '../machine/chip'
import { compareDrawings } from '../machine/compare'
import type { Machine } from '../machine/machine'
import { TURTLE_CHIP, type Segment, type TurtleChip } from '../machine/turtle'
import type { CheckItem } from './check'
import type { Exercise } from './exercises'

export type ChipId = 'turtle'

export const DEFAULT_CHIP: ChipId = 'turtle'

/**
 * How exercises on one chip are graded. G is the goal: what the reference
 * solution leaves behind when it finishes.
 */
export interface ChipKind<C extends Chip = Chip, G = unknown> {
  def: ChipDef<C>
  /** The goal, taken from a machine that ran the reference solution to the end. */
  goalOf(machine: Machine<C>): G
  /** True if the goal shows nothing, so there is nothing to preview or overlay. */
  isEmpty(goal: G): boolean
  /** Compare a finished run with the goal. */
  compare(machine: Machine<C>, goal: G, ex: Exercise): CheckItem
}

const turtle: ChipKind<TurtleChip, Segment[]> = {
  def: TURTLE_CHIP,
  goalOf: (machine) => machine.chip.segments,
  isEmpty: (goal) => goal.length === 0,
  compare(machine, goal, ex) {
    const diff = compareDrawings(machine.chip.segments, goal, { matchColor: ex.matchColor })
    if (diff.match) return { ok: true, text: 'The drawing matches the goal.' }
    const parts: string[] = []
    if (diff.missing) parts.push(`${diff.missing} goal pixel(s) not drawn`)
    if (diff.extra) parts.push(`${diff.extra} pixel(s) drawn outside the goal`)
    return { ok: false, text: `The drawing doesn't match yet: ${parts.join(', ')}.` }
  },
}

export const CHIPS: Record<ChipId, ChipKind> = { turtle }

export const chipIdOf = (ex: Pick<Exercise, 'chip'>): ChipId => ex.chip ?? DEFAULT_CHIP

/** The chip the exercise runs on. */
export const chipOf = (ex: Pick<Exercise, 'chip'>): ChipKind => CHIPS[chipIdOf(ex)]
