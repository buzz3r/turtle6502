import type { ComponentType } from 'react'
import { url } from '../paths'
import { AddSubtract } from './AddSubtract'
import { AddressModes } from './AddressModes'
import { BitsMasks } from './BitsMasks'
import { Branches } from './Branches'
import { Collision } from './Collision'
import { Division } from './Division'
import { FirstSteps } from './FirstSteps'
import { FixedPoint } from './FixedPoint'
import { FrameLoop } from './FrameLoop'
import { Indexed } from './Indexed'
import { Indirect } from './Indirect'
import { Interrupts } from './Interrupts'
import { PixelChipLesson } from './PixelChip'
import { ShiftRotate } from './ShiftRotate'
import { SignedNumbers } from './SignedNumbers'
import { Subroutines } from './Subroutines'

export interface Lesson {
  id: string
  /** Topic group, like the exercises' lesson labels. */
  topic: string
  title: string
  /** One sentence for the lesson list. */
  summary: string
  Content: ComponentType
}

/** In reading order. The lessons page groups them by topic, in order of first appearance. */
export const LESSONS: Lesson[] = [
  {
    id: 'first-steps',
    topic: 'Basics',
    title: 'First steps',
    summary:
      'Registers and memory, load and store, values and addresses, transfers, counting, flags, loops, and the assembler’s syntax.',
    Content: FirstSteps,
  },
  {
    id: 'signed-numbers',
    topic: 'Numbers',
    title: 'Signed numbers',
    summary: 'How a byte holds −128 to 127 in two’s complement, the N and V flags, and how to negate a number.',
    Content: SignedNumbers,
  },
  {
    id: 'add-subtract',
    topic: 'Arithmetic',
    title: 'Adding and subtracting',
    summary:
      'ADC and SBC, the carry as overflow and as borrow, numbers bigger than a byte, and comparing them.',
    Content: AddSubtract,
  },
  {
    id: 'shift-and-rotate',
    topic: 'Arithmetic',
    title: 'Shifting and rotating bits',
    summary:
      'Move bits left and right to multiply and divide by two, chain bytes through the carry, and multiply by ten.',
    Content: ShiftRotate,
  },
  {
    id: 'bits-and-masks',
    topic: 'Arithmetic',
    title: 'Bits and masks',
    summary:
      'Clear, set and flip chosen bits with AND, ORA and EOR, test them with AND and BIT, and name them with constants.',
    Content: BitsMasks,
  },
  {
    id: 'division',
    topic: 'Arithmetic',
    title: 'Division and decimal digits',
    summary:
      'Divide by subtracting and by long division, split a number into decimal digits, and count in BCD with SED and CLD.',
    Content: Division,
  },
  {
    id: 'subroutines',
    topic: 'Subroutines',
    title: 'Subroutines and the stack',
    summary:
      'Call code with JSR and RTS, nest calls on the stack, keep registers safe across a call, and jump through a table with RTS.',
    Content: Subroutines,
  },
  {
    id: 'address-modes',
    topic: 'Address modes',
    title: 'Values and addresses',
    summary:
      'What the operand of an instruction can be: nothing, a value, or one address. Opcodes, immediate, absolute and zero page.',
    Content: AddressModes,
  },
  {
    id: 'indexed',
    topic: 'Address modes',
    title: 'Indexed addressing',
    summary: 'Add X or Y to an address to work through tables and records, and how zero page indexing wraps around.',
    Content: Indexed,
  },
  {
    id: 'branches',
    topic: 'Address modes',
    title: 'Branches and relative addresses',
    summary: 'How a branch stores the distance to its target, how far it reaches, and what to do when it doesn’t.',
    Content: Branches,
  },
  {
    id: 'indirect',
    topic: 'Address modes',
    title: 'Indirect addressing: pointers',
    summary: 'Follow addresses stored in memory: JMP through vectors, and reach data anywhere with (pointer),Y.',
    Content: Indirect,
  },
  {
    id: 'interrupts',
    topic: 'Interrupts',
    title: 'Interrupts',
    summary:
      'Let the hardware call your code: the IRQ vector, the Turtle Chip’s events, handlers that acknowledge and save registers, the timer, chaining handlers and the NMI.',
    Content: Interrupts,
  },
  {
    id: 'pixel-chip',
    topic: 'Pixel Chip',
    title: 'The Pixel Chip',
    summary:
      'A screen for games: the screen as memory, sprites drawn with XOR, collisions, the hex font, the keypad, timers and sound, and state machines.',
    Content: PixelChipLesson,
  },
  {
    id: 'frame-loop',
    topic: 'Game engine',
    title: 'The frame loop',
    summary:
      'What a real NES game does every frame: the whole game in the frame interrupt, picture first, keys pressed versus held, and jump tables after the JSR.',
    Content: FrameLoop,
  },
  {
    id: 'fixed-point',
    topic: 'Game engine',
    title: 'Fixed-point motion',
    summary:
      'Positions and speeds with fractions of a pixel, gravity, a top speed, negative speeds, and why holding the button makes a jump higher.',
    Content: FixedPoint,
  },
  {
    id: 'collision',
    topic: 'Game engine',
    title: 'Collision',
    summary:
      'Hitboxes compared one axis at a time, the level as a map of tiles, the points to test, and landing exactly on top.',
    Content: Collision,
  },
]

export const lessonUrl = (id: string) => url(`lessons/${encodeURIComponent(id)}`)

export const findLesson = (id: string) => LESSONS.find((l) => l.id === id)

/** The lessons grouped by topic, topics in order of their first lesson. */
export function lessonsByTopic(): { topic: string; lessons: Lesson[] }[] {
  const groups = new Map<string, Lesson[]>()
  for (const lesson of LESSONS) groups.set(lesson.topic, [...(groups.get(lesson.topic) ?? []), lesson])
  return [...groups].map(([topic, lessons]) => ({ topic, lessons }))
}
