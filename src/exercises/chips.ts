// The chips an exercise can run on, and how each one turns a run into a goal
// and compares a run with it. The UI side lives in src/ui/chipViews.tsx.

import type { Chip, ChipDef } from '../machine/chip'
import { compareDrawings } from '../machine/compare'
import type { Machine } from '../machine/machine'
import { PIXEL_CHIP, PIXEL_H, PIXEL_W, type PixelChip } from '../machine/pixel'
import { TURTLE_CHIP, type Segment, type TurtleChip } from '../machine/turtle'
import type { CheckItem } from './check'
import type { Exercise } from './exercises'

export type ChipId = 'turtle' | 'pixel'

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
  /** Press or release a key, for the scripted input of an exercise (see Exercise.input). */
  press(machine: Machine<C>, key: number, down: boolean): void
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
  press: (machine, key, down) => {
    if (down) machine.chip.pressKey(key)
  },
}

/** The Pixel Chip's goal: the 256 bytes of its screen. */
const pixel: ChipKind<PixelChip, Uint8Array> = {
  def: PIXEL_CHIP,
  goalOf: (machine) => machine.chip.screen(),
  isEmpty: (goal) => goal.every((b) => b === 0),
  compare(machine, goal) {
    const screen = machine.chip.screen()
    let missing = 0
    let extra = 0
    for (let y = 0; y < PIXEL_H; y++) {
      for (let x = 0; x < PIXEL_W; x++) {
        const want = isSet(goal, x, y)
        const have = isSet(screen, x, y)
        if (want && !have) missing++
        if (have && !want) extra++
      }
    }
    if (!missing && !extra) return { ok: true, text: 'The screen matches the goal.' }
    const parts: string[] = []
    if (missing) parts.push(`${missing} goal pixel(s) not lit`)
    if (extra) parts.push(`${extra} pixel(s) lit outside the goal`)
    return { ok: false, text: `The screen doesn't match yet: ${parts.join(', ')}.` }
  },
  press: (machine, key, down) => machine.chip.setKey(key, down),
}

/** Whether pixel (x, y) is lit in a copy of the Pixel Chip's screen. */
export const isSet = (screen: Uint8Array, x: number, y: number) =>
  (screen[y * (PIXEL_W / 8) + (x >> 3)] & (0x80 >> (x & 7))) !== 0

export const CHIPS: Record<ChipId, ChipKind> = { turtle, pixel }

export const chipIdOf = (ex: Pick<Exercise, 'chip'>): ChipId => ex.chip ?? DEFAULT_CHIP

/** The chip the exercise runs on. */
export const chipOf = (ex: Pick<Exercise, 'chip'>): ChipKind => CHIPS[chipIdOf(ex)]
