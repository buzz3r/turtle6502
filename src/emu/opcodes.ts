// The documented NMOS 6502 instruction set, shared by the CPU and the assembler.

export type Mode =
  | 'imp' // implied:            CLC
  | 'acc' // accumulator:        ASL A
  | 'imm' // immediate:          LDA #$10
  | 'zp' //  zero page:          LDA $10
  | 'zpx' // zero page,X:        LDA $10,X
  | 'zpy' // zero page,Y:        LDX $10,Y
  | 'abs' // absolute:           LDA $1234
  | 'abx' // absolute,X:         LDA $1234,X
  | 'aby' // absolute,Y:         LDA $1234,Y
  | 'ind' // indirect:           JMP ($1234)
  | 'izx' // indexed indirect:   LDA ($10,X)
  | 'izy' // indirect indexed:   LDA ($10),Y
  | 'rel' // relative:           BNE label

export interface OpInfo {
  opcode: number
  mnemonic: string
  mode: Mode
  cycles: number
  /** Takes one extra cycle when the indexed address crosses a page boundary. */
  pagePenalty: boolean
}

export const MODE_SIZE: Record<Mode, number> = {
  imp: 1,
  acc: 1,
  imm: 2,
  zp: 2,
  zpx: 2,
  zpy: 2,
  abs: 3,
  abx: 3,
  aby: 3,
  ind: 3,
  izx: 2,
  izy: 2,
  rel: 2,
}

/** Readable names of the address modes. */
export const MODE_NAMES: Record<Mode, string> = {
  imp: 'implied',
  acc: 'accumulator',
  imm: 'immediate',
  zp: 'zero page',
  zpx: 'zero page,X',
  zpy: 'zero page,Y',
  abs: 'absolute',
  abx: 'absolute,X',
  aby: 'absolute,Y',
  ind: 'indirect',
  izx: '(indirect,X)',
  izy: '(indirect),Y',
  rel: 'relative',
}

/** How an instruction is written in each mode, e.g. example('LDA', 'izy') is "LDA ($10),Y". */
export function example(mnemonic: string, mode: Mode): string {
  switch (mode) {
    case 'imp': return mnemonic
    case 'acc': return `${mnemonic} A`
    case 'imm': return `${mnemonic} #$10`
    case 'zp': return `${mnemonic} $10`
    case 'zpx': return `${mnemonic} $10,X`
    case 'zpy': return `${mnemonic} $10,Y`
    case 'abs': return `${mnemonic} $1234`
    case 'abx': return `${mnemonic} $1234,X`
    case 'aby': return `${mnemonic} $1234,Y`
    case 'ind': return `${mnemonic} ($1234)`
    case 'izx': return `${mnemonic} ($10,X)`
    case 'izy': return `${mnemonic} ($10),Y`
    case 'rel': return `${mnemonic} label`
  }
}

export const OPCODES: (OpInfo | undefined)[] = new Array(256).fill(undefined)
/** mnemonic -> mode -> opcode */
export const ENCODE = new Map<string, Map<Mode, number>>()

function def(opcode: number, mnemonic: string, mode: Mode, cycles: number, pagePenalty = false) {
  OPCODES[opcode] = { opcode, mnemonic, mode, cycles, pagePenalty }
  let modes = ENCODE.get(mnemonic)
  if (!modes) {
    modes = new Map()
    ENCODE.set(mnemonic, modes)
  }
  modes.set(mode, opcode)
}

// The eight "ALU" instructions share one opcode layout.
function alu(mnemonic: string, base: number) {
  def(base + 0x01, mnemonic, 'izx', 6)
  def(base + 0x05, mnemonic, 'zp', 3)
  def(base + 0x09, mnemonic, 'imm', 2)
  def(base + 0x0d, mnemonic, 'abs', 4)
  def(base + 0x11, mnemonic, 'izy', 5, true)
  def(base + 0x15, mnemonic, 'zpx', 4)
  def(base + 0x19, mnemonic, 'aby', 4, true)
  def(base + 0x1d, mnemonic, 'abx', 4, true)
}
alu('ORA', 0x00)
alu('AND', 0x20)
alu('EOR', 0x40)
alu('ADC', 0x60)
alu('LDA', 0xa0)
alu('CMP', 0xc0)
alu('SBC', 0xe0)

// STA: like the ALU group, but no immediate mode and no page-cross bonus.
def(0x81, 'STA', 'izx', 6)
def(0x85, 'STA', 'zp', 3)
def(0x8d, 'STA', 'abs', 4)
def(0x91, 'STA', 'izy', 6)
def(0x95, 'STA', 'zpx', 4)
def(0x99, 'STA', 'aby', 5)
def(0x9d, 'STA', 'abx', 5)

// Read-modify-write shifts and rotates.
function shift(mnemonic: string, base: number) {
  def(base + 0x0a, mnemonic, 'acc', 2)
  def(base + 0x06, mnemonic, 'zp', 5)
  def(base + 0x16, mnemonic, 'zpx', 6)
  def(base + 0x0e, mnemonic, 'abs', 6)
  def(base + 0x1e, mnemonic, 'abx', 7)
}
shift('ASL', 0x00)
shift('ROL', 0x20)
shift('LSR', 0x40)
shift('ROR', 0x60)

for (const [mnemonic, base] of [['DEC', 0xc0], ['INC', 0xe0]] as const) {
  def(base + 0x06, mnemonic, 'zp', 5)
  def(base + 0x16, mnemonic, 'zpx', 6)
  def(base + 0x0e, mnemonic, 'abs', 6)
  def(base + 0x1e, mnemonic, 'abx', 7)
}

// Branches
for (const [mnemonic, opcode] of [
  ['BPL', 0x10], ['BMI', 0x30], ['BVC', 0x50], ['BVS', 0x70],
  ['BCC', 0x90], ['BCS', 0xb0], ['BNE', 0xd0], ['BEQ', 0xf0],
] as const) {
  def(opcode, mnemonic, 'rel', 2)
}

// Implied, single byte
for (const [mnemonic, opcode, cycles] of [
  ['BRK', 0x00, 7], ['PHP', 0x08, 3], ['CLC', 0x18, 2], ['PLP', 0x28, 4],
  ['SEC', 0x38, 2], ['RTI', 0x40, 6], ['PHA', 0x48, 3], ['CLI', 0x58, 2],
  ['RTS', 0x60, 6], ['PLA', 0x68, 4], ['SEI', 0x78, 2], ['DEY', 0x88, 2],
  ['TXA', 0x8a, 2], ['TYA', 0x98, 2], ['TXS', 0x9a, 2], ['TAY', 0xa8, 2],
  ['TAX', 0xaa, 2], ['CLV', 0xb8, 2], ['TSX', 0xba, 2], ['INY', 0xc8, 2],
  ['DEX', 0xca, 2], ['CLD', 0xd8, 2], ['INX', 0xe8, 2], ['NOP', 0xea, 2],
  ['SED', 0xf8, 2],
] as const) {
  def(opcode, mnemonic, 'imp', cycles)
}

def(0x20, 'JSR', 'abs', 6)
def(0x4c, 'JMP', 'abs', 3)
def(0x6c, 'JMP', 'ind', 5)

def(0x24, 'BIT', 'zp', 3)
def(0x2c, 'BIT', 'abs', 4)

def(0xa2, 'LDX', 'imm', 2)
def(0xa6, 'LDX', 'zp', 3)
def(0xb6, 'LDX', 'zpy', 4)
def(0xae, 'LDX', 'abs', 4)
def(0xbe, 'LDX', 'aby', 4, true)

def(0xa0, 'LDY', 'imm', 2)
def(0xa4, 'LDY', 'zp', 3)
def(0xb4, 'LDY', 'zpx', 4)
def(0xac, 'LDY', 'abs', 4)
def(0xbc, 'LDY', 'abx', 4, true)

def(0x86, 'STX', 'zp', 3)
def(0x96, 'STX', 'zpy', 4)
def(0x8e, 'STX', 'abs', 4)

def(0x84, 'STY', 'zp', 3)
def(0x94, 'STY', 'zpx', 4)
def(0x8c, 'STY', 'abs', 4)

def(0xe0, 'CPX', 'imm', 2)
def(0xe4, 'CPX', 'zp', 3)
def(0xec, 'CPX', 'abs', 4)

def(0xc0, 'CPY', 'imm', 2)
def(0xc4, 'CPY', 'zp', 3)
def(0xcc, 'CPY', 'abs', 4)

const hex2 = (v: number) => '$' + v.toString(16).toUpperCase().padStart(2, '0')
const hex4 = (v: number) => '$' + v.toString(16).toUpperCase().padStart(4, '0')

/** Disassemble the instruction at `addr`. `read` must not have side effects. */
export function disassemble(read: (addr: number) => number, addr: number): { text: string; size: number } {
  const info = OPCODES[read(addr)]
  if (!info) return { text: `.byte ${hex2(read(addr))}`, size: 1 }
  const lo = read((addr + 1) & 0xffff)
  const word = lo | (read((addr + 2) & 0xffff) << 8)
  const m = info.mnemonic
  let operand = ''
  switch (info.mode) {
    case 'imp': break
    case 'acc': operand = 'A'; break
    case 'imm': operand = '#' + hex2(lo); break
    case 'zp': operand = hex2(lo); break
    case 'zpx': operand = hex2(lo) + ',X'; break
    case 'zpy': operand = hex2(lo) + ',Y'; break
    case 'abs': operand = hex4(word); break
    case 'abx': operand = hex4(word) + ',X'; break
    case 'aby': operand = hex4(word) + ',Y'; break
    case 'ind': operand = `(${hex4(word)})`; break
    case 'izx': operand = `(${hex2(lo)},X)`; break
    case 'izy': operand = `(${hex2(lo)}),Y`; break
    case 'rel': operand = hex4((addr + 2 + (lo < 0x80 ? lo : lo - 0x100)) & 0xffff); break
  }
  return { text: operand ? `${m} ${operand}` : m, size: MODE_SIZE[info.mode] }
}
