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

export const bit = (value: number, n: number) => ((value >> n) & 1) as 0 | 1

export const hex2 = (v: number) => '$' + v.toString(16).toUpperCase().padStart(2, '0')

export const bin8 = (v: number) => '%' + v.toString(2).padStart(8, '0')
