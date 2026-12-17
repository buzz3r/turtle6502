export type ShiftOp = 'ASL' | 'LSR' | 'ROL' | 'ROR'

export const isLeft = (op: ShiftOp) => op === 'ASL' || op === 'ROL'

/** Shift or rotate a byte, like the 6502 does. Returns the new value and carry. */
export function shift(op: ShiftOp, value: number, carry: 0 | 1 = 0): { value: number; carry: 0 | 1 } {
  switch (op) {
    case 'ASL':
      return { value: (value << 1) & 0xff, carry: bit(value, 7) }
    case 'ROL':
      return { value: ((value << 1) | carry) & 0xff, carry: bit(value, 7) }
    case 'LSR':
      return { value: value >> 1, carry: bit(value, 0) }
    case 'ROR':
      return { value: (value >> 1) | (carry << 7), carry: bit(value, 0) }
  }
}

export type LogicOp = 'AND' | 'ORA' | 'EOR'

/** AND, ORA or EOR of two bytes, like the 6502 does it: each bit on its own. */
export function logic(op: LogicOp, a: number, value: number): number {
  switch (op) {
    case 'AND':
      return a & value
    case 'ORA':
      return a | value
    case 'EOR':
      return a ^ value
  }
}

/** The flags BIT sets: N and V are bits 7 and 6 of the byte, Z = 1 if A AND the byte is 0. */
export function bitTest(a: number, value: number): { n: 0 | 1; v: 0 | 1; z: 0 | 1 } {
  return { n: bit(value, 7), v: bit(value, 6), z: (a & value) === 0 ? 1 : 0 }
}

export const bit = (value: number, n: number) => ((value >> n) & 1) as 0 | 1

export const hex2 = (v: number) => '$' + v.toString(16).toUpperCase().padStart(2, '0')

export const bin8 = (v: number) => '%' + v.toString(2).padStart(8, '0')
