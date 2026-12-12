// How each chip appears in the UI: its screen, its register panel and the
// preview of an exercise's goal. Grading lives in src/exercises/chips.ts.

import type { ComponentType } from 'react'
import type { ChipId } from '../exercises/chips'
import type { Chip } from '../machine/chip'
import type { Machine } from '../machine/machine'
import { IoPanel, PixelPanel } from './IoPanel'
import { PixelPreview } from './PixelPreview'
import { PixelScreen } from './PixelScreen'
import { Screen } from './Screen'
import { TurtlePreview } from './TurtlePreview'

export interface ScreenProps {
  machine: Machine<Chip>
  /** The exercise's goal (see ChipKind.goalOf); null without one. */
  goal: unknown
  showGoal: boolean
  /** Changes whenever the machine state may have changed. */
  tick: number
  /** The program is running (not paused, stepped or halted). */
  running: boolean
}

export interface ChipView {
  Screen: ComponentType<ScreenProps>
  /** The chip's registers, for the side panel. */
  Panel: ComponentType<{ machine: Machine<Chip> }>
  /** A small picture of the goal for the exercise list. */
  Preview: ComponentType<{ goal: unknown }>
}

/**
 * Each chip's components take that chip's machine and goal. The app only
 * ever pairs them with a machine built from the same chip, so the casts here
 * are where the chip-specific types meet the generic app.
 */
function view<M, G>(v: {
  Screen: ComponentType<{ machine: M; goal: G; showGoal: boolean; tick: number; running?: boolean }>
  Panel: ComponentType<{ machine: M }>
  Preview: ComponentType<{ goal: G }>
}): ChipView {
  return v as unknown as ChipView
}

export const VIEWS: Record<ChipId, ChipView> = {
  turtle: view({ Screen, Panel: IoPanel, Preview: TurtlePreview }),
  pixel: view({ Screen: PixelScreen, Panel: PixelPanel, Preview: PixelPreview }),
}
