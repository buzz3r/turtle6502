import type { ComponentType } from 'react'
import { url } from '../paths'
import { AddSubtract } from './AddSubtract'
import { AddressModes } from './AddressModes'
import { Branches } from './Branches'
import { Indexed } from './Indexed'
import { Indirect } from './Indirect'
import { ShiftRotate } from './ShiftRotate'
import { SignedNumbers } from './SignedNumbers'
import { Subroutines } from './Subroutines'

const BOOK = 'Based on Jim Butterfield, Machine Language for Commodore Machines'
const CH4 = `${BOOK}, chapter 4`
const CH5 = `${BOOK}, chapter 5`

export interface Lesson {
  id: string
  /** Topic group, like the exercises' lesson labels. */
  topic: string
  title: string
  /** One sentence for the lesson list. */
  summary: string
  /** Where the material comes from. */
  source?: string
  Content: ComponentType
}

/** In reading order. The lessons page groups them by topic, in order of first appearance. */
export const LESSONS: Lesson[] = [
  {
    id: 'signed-numbers',
    topic: 'Numbers',
    title: 'Signed numbers',
    summary: 'How a byte holds −128 to 127 in two’s complement, the N and V flags, and how to negate a number.',
    source: `${BOOK}, chapter 3, “Signed Numbers” (p. 43), and chapter 4, “Numbers: Signed and Unsigned” (p. 58).`,
    Content: SignedNumbers,
  },
  {
    id: 'add-subtract',
    topic: 'Arithmetic',
    title: 'Adding and subtracting',
    summary:
      'ADC and SBC, the carry as overflow and as borrow, numbers bigger than a byte, and comparing them.',
    source: `${CH4}, “Big Numbers” to “Comparing Numbers” (pp. 58–61).`,
    Content: AddSubtract,
  },
  {
    id: 'shift-and-rotate',
    topic: 'Arithmetic',
    title: 'Shifting and rotating bits',
    summary:
      'Move bits left and right to multiply and divide by two, chain bytes through the carry, and multiply by ten.',
    source: `${CH4}, “Left Shift” to “Comments on Shift and Rotate” (pp. 61–65).`,
    Content: ShiftRotate,
  },
  {
    id: 'subroutines',
    topic: 'Subroutines',
    title: 'Subroutines and the stack',
    summary: 'Call code with JSR and RTS, nest calls on the stack, and keep registers safe across a call.',
    source: `${CH4}, “Subroutines” (pp. 65–68).`,
    Content: Subroutines,
  },
  {
    id: 'address-modes',
    topic: 'Address modes',
    title: 'Values and addresses',
    summary:
      'What the operand of an instruction can be: nothing, a value, or one address. Opcodes, immediate, absolute and zero page.',
    source: `${CH5}, “No Address: Implied Mode” to “Zero-Page Mode” (pp. 72–77).`,
    Content: AddressModes,
  },
  {
    id: 'indexed',
    topic: 'Address modes',
    title: 'Indexed addressing',
    summary: 'Add X or Y to an address to work through tables and records, and how zero page indexing wraps around.',
    source: `${CH5}, “Absolute, Indexed Mode” and “Zero-Page, Indexed” (pp. 77–78).`,
    Content: Indexed,
  },
  {
    id: 'branches',
    topic: 'Address modes',
    title: 'Branches and relative addresses',
    summary: 'How a branch stores the distance to its target, how far it reaches, and what to do when it doesn’t.',
    source: `${CH5}, “Branching: Relative Address Mode” (pp. 79–80).`,
    Content: Branches,
  },
  {
    id: 'indirect',
    topic: 'Address modes',
    title: 'Indirect addressing: pointers',
    summary: 'Follow addresses stored in memory: JMP through vectors, and reach data anywhere with (pointer),Y.',
    source: `${CH5}, “Jumps in Indirect Mode” to “The Great Zero-Page Hunt” (pp. 80–84).`,
    Content: Indirect,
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
