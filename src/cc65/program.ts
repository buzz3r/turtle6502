// An assembled program, as the editor, the machine and the checker see it.

import type { Mode } from '../emu/opcodes'

/** Where the linker configs place the CODE segment; execution starts here. */
export const LOAD_ADDRESS = 0x0600

export interface AsmError {
  line: number // 1-based; 0 when the error has no line
  message: string
}

export interface Segment {
  start: number
  bytes: number[]
}

export interface AsmInstruction {
  line: number
  addr: number
  mnemonic: string
  mode: Mode
}

export interface AsmResult {
  ok: boolean
  errors: AsmError[]
  segments: Segment[]
  /** Where execution starts. */
  entry: number
  /** Total number of bytes. */
  size: number
  symbols: Map<string, number>
  /** Instruction start address -> source line (1-based). */
  addrToLine: Map<number, number>
  instructions: AsmInstruction[]
}

/** A program with no bytes: with errors it failed to assemble, without it is simply empty. */
export function emptyProgram(errors: AsmError[] = []): AsmResult {
  return {
    ok: errors.length === 0,
    errors,
    segments: [],
    entry: LOAD_ADDRESS,
    size: 0,
    symbols: new Map(),
    addrToLine: new Map(),
    instructions: [],
  }
}
