/** A short explanation of one 6502 instruction, for tooltips. */
export interface MnemonicInfo {
  /** What the letters stand for. */
  name: string
  /** What it does, in a sentence or two. */
  does: string
  /** The flags it changes, or '' for none. */
  flags: string
}

const m = (name: string, does: string, flags = ''): MnemonicInfo => ({ name, does, flags })

export const MNEMONICS: Record<string, MnemonicInfo> = {
  // Load and store
  LDA: m('Load A', 'Copies a value, or the byte at an address, into A.', 'N Z'),
  LDX: m('Load X', 'Copies a value, or the byte at an address, into X.', 'N Z'),
  LDY: m('Load Y', 'Copies a value, or the byte at an address, into Y.', 'N Z'),
  STA: m('Store A', 'Writes A to an address. A keeps its value.'),
  STX: m('Store X', 'Writes X to an address. X keeps its value.'),
  STY: m('Store Y', 'Writes Y to an address. Y keeps its value.'),

  // Transfers
  TAX: m('Transfer A to X', 'Copies A into X.', 'N Z'),
  TAY: m('Transfer A to Y', 'Copies A into Y.', 'N Z'),
  TXA: m('Transfer X to A', 'Copies X into A.', 'N Z'),
  TYA: m('Transfer Y to A', 'Copies Y into A.', 'N Z'),
  TSX: m('Transfer SP to X', 'Copies the stack pointer into X.', 'N Z'),
  TXS: m('Transfer X to SP', 'Copies X into the stack pointer.'),

  // Arithmetic
  ADC: m('Add with carry', 'A = A + value + carry. Clear the carry with CLC first. Afterwards C = 1 if the sum didn’t fit in a byte.', 'N V Z C'),
  SBC: m('Subtract with carry', 'A = A − value − (1 − carry). Set the carry with SEC first. Afterwards C = 0 if the result needed a borrow.', 'N V Z C'),
  INC: m('Increment memory', 'Adds 1 to the byte at an address. $FF wraps around to $00.', 'N Z'),
  DEC: m('Decrement memory', 'Subtracts 1 from the byte at an address. $00 wraps around to $FF.', 'N Z'),
  INX: m('Increment X', 'Adds 1 to X. $FF wraps around to $00.', 'N Z'),
  INY: m('Increment Y', 'Adds 1 to Y. $FF wraps around to $00.', 'N Z'),
  DEX: m('Decrement X', 'Subtracts 1 from X. $00 wraps around to $FF.', 'N Z'),
  DEY: m('Decrement Y', 'Subtracts 1 from Y. $00 wraps around to $FF.', 'N Z'),

  // Logic
  AND: m('Logical AND', 'Keeps only the bits of A that are also set in the value. Use it to clear bits, or to test one: Z = 1 if it was 0.', 'N Z'),
  ORA: m('Logical OR', 'Sets the bits of A that are set in the value. Use it to set bits.', 'N Z'),
  EOR: m('Exclusive OR', 'Flips the bits of A that are set in the value. EOR #$FF flips all eight.', 'N Z'),
  BIT: m('Bit test', 'Tests the byte at an address without changing A: N = its bit 7, V = its bit 6, Z = 1 if A AND the byte is 0.', 'N V Z'),

  // Shifts and rotates
  ASL: m('Arithmetic shift left', 'Moves every bit one place left: doubles the value. A 0 comes in at bit 0, bit 7 goes into the carry.', 'N Z C'),
  LSR: m('Logical shift right', 'Moves every bit one place right: halves the value. A 0 comes in at bit 7, bit 0 goes into the carry.', 'N Z C'),
  ROL: m('Rotate left', 'Like ASL, but the old carry comes in at bit 0. Chains a left shift across several bytes.', 'N Z C'),
  ROR: m('Rotate right', 'Like LSR, but the old carry comes in at bit 7. Chains a right shift across several bytes.', 'N Z C'),

  // Compare
  CMP: m('Compare A', 'Subtracts a value from A without keeping the result. Z = 1 if equal, C = 1 if A ≥ value (unsigned).', 'N Z C'),
  CPX: m('Compare X', 'Subtracts a value from X without keeping the result. Z = 1 if equal, C = 1 if X ≥ value (unsigned).', 'N Z C'),
  CPY: m('Compare Y', 'Subtracts a value from Y without keeping the result. Z = 1 if equal, C = 1 if Y ≥ value (unsigned).', 'N Z C'),

  // Branches
  BEQ: m('Branch if equal', 'Jumps if Z = 1: the last result was 0, or a compare found the values equal.'),
  BNE: m('Branch if not equal', 'Jumps if Z = 0: the last result wasn’t 0, or a compare found the values different.'),
  BCS: m('Branch if carry set', 'Jumps if C = 1. After CMP: A ≥ value. After SBC: no borrow.'),
  BCC: m('Branch if carry clear', 'Jumps if C = 0. After CMP: A < value. After ADC: the sum fit in a byte.'),
  BMI: m('Branch if minus', 'Jumps if N = 1: bit 7 of the last result is set, so as a signed number it’s negative.'),
  BPL: m('Branch if plus', 'Jumps if N = 0: bit 7 of the last result is clear, so as a signed number it’s 0 or more.'),
  BVS: m('Branch if overflow set', 'Jumps if V = 1: the last signed addition or subtraction didn’t fit in −128…127.'),
  BVC: m('Branch if overflow clear', 'Jumps if V = 0.'),

  // Jumps and subroutines
  JMP: m('Jump', 'Continues the program at another address. JMP (vector) jumps to the address stored in the vector.'),
  JSR: m('Jump to subroutine', 'Pushes the return address onto the stack, then jumps. The subroutine returns with RTS.'),
  RTS: m('Return from subroutine', 'Pulls the return address from the stack and continues right after the JSR.'),
  BRK: m('Break', 'Stops the program here.'),
  RTI: m('Return from interrupt', 'Pulls the flags and the return address from the stack, to end an interrupt handler.', 'all'),
  NOP: m('No operation', 'Does nothing for 2 cycles.'),

  // Stack
  PHA: m('Push A', 'Puts a copy of A on the stack.'),
  PLA: m('Pull A', 'Takes the top byte off the stack and puts it in A.', 'N Z'),
  PHP: m('Push processor status', 'Puts a copy of the flags on the stack.'),
  PLP: m('Pull processor status', 'Takes the top byte off the stack and puts it in the flags.', 'all'),

  // Flags
  CLC: m('Clear carry', 'Sets C to 0. Do this before ADC.', 'C'),
  SEC: m('Set carry', 'Sets C to 1. Do this before SBC.', 'C'),
  CLV: m('Clear overflow', 'Sets V to 0.', 'V'),
  CLD: m('Clear decimal', 'Turns decimal mode off: ADC and SBC work in binary.', 'D'),
  SED: m('Set decimal', 'Turns decimal mode on: ADC and SBC work on BCD digits.', 'D'),
  CLI: m('Clear interrupt disable', 'Allows interrupts.', 'I'),
  SEI: m('Set interrupt disable', 'Blocks interrupts.', 'I'),
}

/** The instructions in groups, in the order the reference page shows them. */
export const MNEMONIC_GROUPS: { title: string; mnemonics: string[] }[] = [
  { title: 'Load and store', mnemonics: ['LDA', 'LDX', 'LDY', 'STA', 'STX', 'STY'] },
  { title: 'Transfer between registers', mnemonics: ['TAX', 'TAY', 'TXA', 'TYA', 'TSX', 'TXS'] },
  { title: 'Add and subtract', mnemonics: ['ADC', 'SBC', 'INC', 'DEC', 'INX', 'INY', 'DEX', 'DEY'] },
  { title: 'Bits', mnemonics: ['AND', 'ORA', 'EOR', 'BIT'] },
  { title: 'Shift and rotate', mnemonics: ['ASL', 'LSR', 'ROL', 'ROR'] },
  { title: 'Compare', mnemonics: ['CMP', 'CPX', 'CPY'] },
  { title: 'Branch', mnemonics: ['BEQ', 'BNE', 'BCS', 'BCC', 'BMI', 'BPL', 'BVS', 'BVC'] },
  { title: 'Jump and subroutines', mnemonics: ['JMP', 'JSR', 'RTS', 'BRK', 'RTI', 'NOP'] },
  { title: 'Stack', mnemonics: ['PHA', 'PLA', 'PHP', 'PLP'] },
  { title: 'Flags', mnemonics: ['CLC', 'SEC', 'CLV', 'CLD', 'SED', 'CLI', 'SEI'] },
]

/** The instruction a snippet like `ADC #1` or `lda signals,x` starts with, if any. */
export function mnemonicOf(snippet: string): string | undefined {
  const word = /^\s*([a-z]{3})(?![\w])/i.exec(snippet)?.[1].toUpperCase()
  return word && word in MNEMONICS ? word : undefined
}
