import type { Mode } from '../emu/opcodes'

export const hex = (v: number, digits: number) => '$' + v.toString(16).toUpperCase().padStart(digits, '0')
export const hex2 = (v: number) => hex(v, 2)
export const hex4 = (v: number) => hex(v, 4)

export interface Resolved {
  /** The address the instruction reads or writes, or null for modes without one. */
  address: number | null
  /** The value, for immediate mode. */
  value?: number
  /** How the CPU got there, one step per entry. */
  steps: string[]
}

/** The assembler syntax of an operand in the given mode. */
export function operandText(mode: Mode, operand: number): string {
  const zp = hex2(operand & 0xff)
  const abs = hex4(operand & 0xffff)
  switch (mode) {
    case 'imp': return ''
    case 'acc': return 'A'
    case 'imm': return '#' + zp
    case 'zp': return zp
    case 'zpx': return zp + ',X'
    case 'zpy': return zp + ',Y'
    case 'abs': return abs
    case 'abx': return abs + ',X'
    case 'aby': return abs + ',Y'
    case 'ind': return `(${abs})`
    case 'izx': return `(${zp},X)`
    case 'izy': return `(${zp}),Y`
    case 'rel': return abs
  }
}

/**
 * Work out an instruction's effective address the way the 6502 does,
 * including its wraparounds. `read` returns memory contents (for pointers).
 * Relative mode is left out: see branchOffset.
 */
export function resolve(
  mode: Mode,
  operand: number,
  regs: { x: number; y: number },
  read: (addr: number) => number,
): Resolved {
  const read16zp = (p: number) => read(p) | (read((p + 1) & 0xff) << 8)
  switch (mode) {
    case 'imp':
      return { address: null, steps: ['No operand: the instruction says everything.'] }
    case 'acc':
      return { address: null, steps: ['The operand is the accumulator A, not memory.'] }
    case 'imm':
      return { address: null, value: operand, steps: [`The value ${hex2(operand)} is part of the instruction.`] }
    case 'zp':
      return { address: operand, steps: [`Zero page address ${hex2(operand)} means ${hex4(operand)}.`] }
    case 'abs':
      return { address: operand, steps: [`The address ${hex4(operand)} is part of the instruction.`] }
    case 'zpx':
    case 'zpy': {
      const r = mode === 'zpx' ? 'X' : 'Y'
      const index = mode === 'zpx' ? regs.x : regs.y
      const sum = operand + index
      const address = sum & 0xff
      const steps = [`${hex2(operand)} + ${r} (${hex2(index)}) = ${hex(sum, sum > 0xff ? 3 : 2)}`]
      if (sum > 0xff) steps.push(`The sum must stay in zero page, so the carry is dropped: ${hex4(address)}.`)
      return { address, steps }
    }
    case 'abx':
    case 'aby': {
      const r = mode === 'abx' ? 'X' : 'Y'
      const index = mode === 'abx' ? regs.x : regs.y
      const sum = operand + index
      const address = sum & 0xffff
      const steps = [`${hex4(operand)} + ${r} (${hex2(index)}) = ${hex4(address)}`]
      if (sum > 0xffff) steps.push('The sum went past $FFFF and wrapped around to the start of memory.')
      else if ((operand & 0xff00) !== (address & 0xff00)) steps.push('The index crossed into the next page: one extra cycle.')
      return { address, steps }
    }
    case 'ind': {
      // The 6502 never carries into the high byte here: JMP ($12FF) reads $12FF and $1200.
      const hiAddr = (operand & 0xff00) | ((operand + 1) & 0xff)
      const address = read(operand) | (read(hiAddr) << 8)
      const steps = [
        `Read the pointer at ${hex4(operand)}: low byte ${hex2(read(operand))}, high byte at ${hex4(hiAddr)}: ${hex2(read(hiAddr))}.`,
        `Jump to ${hex4(address)}.`,
      ]
      if (hiAddr !== operand + 1) steps.splice(1, 0, `Careful: the 6502 reads the high byte from ${hex4(hiAddr)}, not ${hex4(operand + 1)}.`)
      return { address, steps }
    }
    case 'izx': {
      const p = (operand + regs.x) & 0xff
      const address = read16zp(p)
      return {
        address,
        steps: [
          `${hex2(operand)} + X (${hex2(regs.x)}) = ${hex2(p)}: the pointer is at ${hex2(p)}/${hex2((p + 1) & 0xff)}.`,
          `It holds ${hex2(read(p))} (low) and ${hex2(read((p + 1) & 0xff))} (high): ${hex4(address)}.`,
        ],
      }
    }
    case 'izy': {
      const base = read16zp(operand)
      const address = (base + regs.y) & 0xffff
      return {
        address,
        steps: [
          `The pointer at ${hex2(operand)}/${hex2((operand + 1) & 0xff)} holds ${hex2(read(operand))} (low) and ${hex2(read((operand + 1) & 0xff))} (high): ${hex4(base)}.`,
          `${hex4(base)} + Y (${hex2(regs.y)}) = ${hex4(address)}`,
        ],
      }
    }
    case 'rel':
      return { address: null, steps: ['Branches use an offset; see branchOffset.'] }
  }
}

/**
 * The offset byte of a branch at `at` that should land on `target`, or null
 * if the target is out of reach. Offsets count from the next instruction.
 */
export function branchOffset(at: number, target: number): number | null {
  const offset = target - (at + 2)
  return offset < -128 || offset > 127 ? null : offset & 0xff
}

/** Where a branch at `at` with the given offset byte lands. */
export function branchTarget(at: number, offsetByte: number): number {
  const signed = offsetByte >= 0x80 ? offsetByte - 256 : offsetByte
  return (at + 2 + signed) & 0xffff
}
