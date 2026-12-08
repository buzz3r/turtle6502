export type Bit = 0 | 1

/** A byte read as a signed number in two's complement: $80–$FF are −128 to −1. */
export const toSigned = (v: number) => (v >= 0x80 ? v - 256 : v)

/** What ADC and SBC leave behind: A, and the C and V flags. */
export interface ByteResult {
  value: number
  carry: Bit
  overflow: Bit
}

/** ADC: A + value + carry. The carry is set if the sum doesn't fit in a byte. */
export function adc(a: number, value: number, carry: Bit): ByteResult {
  const sum = a + value + carry
  const result = sum & 0xff
  return { value: result, carry: sum > 0xff ? 1 : 0, overflow: (a ^ result) & (value ^ result) & 0x80 ? 1 : 0 }
}

/** SBC: A − value − (1 − carry). The carry stays set unless the result needed a borrow. */
export function sbc(a: number, value: number, carry: Bit): ByteResult {
  // The 6502 subtracts by adding the inverted value, so the flags follow ADC's rules.
  return adc(a, value ^ 0xff, carry)
}

/** One byte of a multi-byte addition or subtraction. */
export interface ByteStep {
  /** 0 is the low byte. */
  index: number
  a: number
  operand: number
  carryIn: Bit
  value: number
  carryOut: Bit
}

/**
 * Add or subtract two numbers of `bytes` bytes, low byte first, the way a
 * CLC/ADC/ADC… or SEC/SBC/SBC… chain does on the 6502.
 */
export function chain(op: 'add' | 'sub', x: number, y: number, bytes = 2): { steps: ByteStep[]; value: number; carry: Bit } {
  let carry: Bit = op === 'add' ? 0 : 1
  let value = 0
  const steps: ByteStep[] = []
  for (let i = 0; i < bytes; i++) {
    const a = (x >> (8 * i)) & 0xff
    const operand = (y >> (8 * i)) & 0xff
    const r = op === 'add' ? adc(a, operand, carry) : sbc(a, operand, carry)
    steps.push({ index: i, a, operand, carryIn: carry, value: r.value, carryOut: r.carry })
    value |= r.value << (8 * i)
    carry = r.carry
  }
  return { steps, value, carry }
}

// --- Subroutine calls -----------------------------------------------------------

/** One line of a small program for the call stepper. */
export interface CallLine {
  addr: number
  /** Instruction size in bytes. */
  size: number
  label?: string
  text: string
  /** For JSR: the label it calls. */
  call?: string
  ret?: boolean
  end?: boolean
}

export interface CallState {
  pc: number
  sp: number
  /** Memory at $0100–$01FF; only what JSR wrote is shown. */
  stack: Map<number, number>
  note: string
}

/** Run a program of JSR, RTS and plain instructions, recording each state. */
export function traceCalls(lines: CallLine[], maxSteps = 100): CallState[] {
  const labels = new Map(lines.filter((l) => l.label).map((l) => [l.label!, l.addr]))
  let state: CallState = { pc: lines[0].addr, sp: 0xff, stack: new Map(), note: 'Start.' }
  const states = [state]
  for (let i = 0; i < maxSteps; i++) {
    const line = lines.find((l) => l.addr === state.pc)
    if (!line || line.end) break
    const stack = new Map(state.stack)
    let { sp } = state
    let pc: number
    let note: string
    if (line.call) {
      const back = line.addr + 2 // the last byte of the JSR itself
      stack.set(0x100 + sp, back >> 8)
      sp = (sp - 1) & 0xff
      stack.set(0x100 + sp, back & 0xff)
      sp = (sp - 1) & 0xff
      pc = labels.get(line.call)!
      note = `JSR pushes ${hex4(back)}, then jumps to ${line.call}.`
    } else if (line.ret) {
      sp = (sp + 1) & 0xff
      const lo = stack.get(0x100 + sp) ?? 0
      sp = (sp + 1) & 0xff
      const hi = stack.get(0x100 + sp) ?? 0
      const back = (hi << 8) | lo
      pc = back + 1
      note = `RTS pulls ${hex4(back)} and continues at ${hex4(pc)}.`
    } else {
      pc = line.addr + line.size
      note = `${line.text.trim()}.`
    }
    state = { pc, sp, stack, note }
    states.push(state)
  }
  return states
}

export const hex4 = (v: number) => '$' + v.toString(16).toUpperCase().padStart(4, '0')
