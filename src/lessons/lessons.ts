import type { ComponentType } from 'react'
import { url } from '../paths'
import { AddressModes } from './AddressModes'
import { Branches } from './Branches'
import { Indexed } from './Indexed'
import { Indirect } from './Indirect'
import { ShiftRotate } from './ShiftRotate'

const CH5 = 'Based on Jim Butterfield, Machine Language for Commodore Machines, chapter 5'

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

export const LESSONS: Lesson[] = [
  {
    id: 'shift-and-rotate',
    topic: 'Arithmetic',
    title: 'Shifting and rotating bits',
    summary:
      'Move bits left and right to multiply and divide by two, chain bytes through the carry, and multiply by ten.',
    source:
      'Based on Jim Butterfield, Machine Language for Commodore Machines, chapter 4, “Left Shift” to “Comments on Shift and Rotate” (pp. 61–65).',
    Content: ShiftRotate,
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
