import { OPCODES } from './opcodes'

export const FLAG = {
  C: 0x01, // carry
  Z: 0x02, // zero
  I: 0x04, // interrupt disable
  D: 0x08, // decimal mode
  B: 0x10, // break (only exists on the stack copy)
  U: 0x20, // unused, always 1
  V: 0x40, // overflow
  N: 0x80, // negative
} as const

export interface Bus {
  read(addr: number): number
  write(addr: number, value: number): void
}

export class IllegalOpcodeError extends Error {
  constructor(
    public opcode: number,
    public addr: number,
  ) {
    super(`Illegal opcode $${opcode.toString(16).toUpperCase().padStart(2, '0')} at $${addr.toString(16).toUpperCase().padStart(4, '0')}`)
  }
}

/** A cycle-counting NMOS 6502 (documented opcodes only). */
export class Cpu {
  a = 0
  x = 0
  y = 0
  sp = 0xfd
  pc = 0
  p = FLAG.U | FLAG.I
  cycles = 0

  constructor(private bus: Bus) {}

  reset() {
    this.a = this.x = this.y = 0
    this.sp = 0xfd
    this.p = FLAG.U | FLAG.I
    this.pc = this.read16(0xfffc)
    this.cycles = 0
  }

  flag(f: number): boolean {
    return (this.p & f) !== 0
  }

  setFlag(f: number, on: boolean) {
    this.p = on ? this.p | f : this.p & ~f
  }

  /** Request a maskable interrupt. Returns false when it is masked by the I flag. */
  irq(): boolean {
    if (this.flag(FLAG.I)) return false
    this.interrupt(0xfffe)
    return true
  }

  nmi() {
    this.interrupt(0xfffa)
  }

  /** Execute one instruction and return the number of cycles it took. */
  step(): number {
    const start = this.cycles
    const pc0 = this.pc
    const opcode = this.read(pc0)
    const info = OPCODES[opcode]
    if (!info) throw new IllegalOpcodeError(opcode, pc0)
    this.pc = (pc0 + 1) & 0xffff

    let ea = 0
    let crossed = false
    switch (info.mode) {
      case 'imp':
      case 'acc':
        break
      case 'imm':
        ea = this.pc
        this.pc = (this.pc + 1) & 0xffff
        break
      case 'zp':
        ea = this.fetch()
        break
      case 'zpx':
        ea = (this.fetch() + this.x) & 0xff
        break
      case 'zpy':
        ea = (this.fetch() + this.y) & 0xff
        break
      case 'abs':
        ea = this.fetch16()
        break
      case 'abx': {
        const base = this.fetch16()
        ea = (base + this.x) & 0xffff
        crossed = (base & 0xff00) !== (ea & 0xff00)
        break
      }
      case 'aby': {
        const base = this.fetch16()
        ea = (base + this.y) & 0xffff
        crossed = (base & 0xff00) !== (ea & 0xff00)
        break
      }
      case 'ind': {
        // NMOS bug: the pointer's high byte is read from the same page.
        const ptr = this.fetch16()
        ea = this.read(ptr) | (this.read((ptr & 0xff00) | ((ptr + 1) & 0xff)) << 8)
        break
      }
      case 'izx': {
        const zp = (this.fetch() + this.x) & 0xff
        ea = this.read(zp) | (this.read((zp + 1) & 0xff) << 8)
        break
      }
      case 'izy': {
        const zp = this.fetch()
        const base = this.read(zp) | (this.read((zp + 1) & 0xff) << 8)
        ea = (base + this.y) & 0xffff
        crossed = (base & 0xff00) !== (ea & 0xff00)
        break
      }
      case 'rel': {
        const off = this.fetch()
        ea = (this.pc + (off < 0x80 ? off : off - 0x100)) & 0xffff
        break
      }
    }

    this.cycles += info.cycles + (info.pagePenalty && crossed ? 1 : 0)
    const acc = info.mode === 'acc'

    switch (info.mnemonic) {
      // Loads and stores
      case 'LDA': this.a = this.nz(this.read(ea)); break
      case 'LDX': this.x = this.nz(this.read(ea)); break
      case 'LDY': this.y = this.nz(this.read(ea)); break
      case 'STA': this.write(ea, this.a); break
      case 'STX': this.write(ea, this.x); break
      case 'STY': this.write(ea, this.y); break

      // Transfers
      case 'TAX': this.x = this.nz(this.a); break
      case 'TAY': this.y = this.nz(this.a); break
      case 'TXA': this.a = this.nz(this.x); break
      case 'TYA': this.a = this.nz(this.y); break
      case 'TSX': this.x = this.nz(this.sp); break
      case 'TXS': this.sp = this.x; break

      // Stack
      case 'PHA': this.push(this.a); break
      case 'PHP': this.push(this.p | FLAG.B | FLAG.U); break
      case 'PLA': this.a = this.nz(this.pull()); break
      case 'PLP': this.p = (this.pull() & ~FLAG.B) | FLAG.U; break

      // Logic
      case 'AND': this.a = this.nz(this.a & this.read(ea)); break
      case 'ORA': this.a = this.nz(this.a | this.read(ea)); break
      case 'EOR': this.a = this.nz(this.a ^ this.read(ea)); break
      case 'BIT': {
        const v = this.read(ea)
        this.setFlag(FLAG.Z, (this.a & v) === 0)
        this.setFlag(FLAG.N, (v & 0x80) !== 0)
        this.setFlag(FLAG.V, (v & 0x40) !== 0)
        break
      }

      // Arithmetic
      case 'ADC': this.adc(this.read(ea)); break
      case 'SBC': this.sbc(this.read(ea)); break
      case 'CMP': this.compare(this.a, this.read(ea)); break
      case 'CPX': this.compare(this.x, this.read(ea)); break
      case 'CPY': this.compare(this.y, this.read(ea)); break

      // Increments and decrements
      case 'INC': this.write(ea, this.nz((this.read(ea) + 1) & 0xff)); break
      case 'DEC': this.write(ea, this.nz((this.read(ea) - 1) & 0xff)); break
      case 'INX': this.x = this.nz((this.x + 1) & 0xff); break
      case 'INY': this.y = this.nz((this.y + 1) & 0xff); break
      case 'DEX': this.x = this.nz((this.x - 1) & 0xff); break
      case 'DEY': this.y = this.nz((this.y - 1) & 0xff); break

      // Shifts and rotates
      case 'ASL': this.rmw(acc, ea, (v) => {
        this.setFlag(FLAG.C, (v & 0x80) !== 0)
        return (v << 1) & 0xff
      }); break
      case 'LSR': this.rmw(acc, ea, (v) => {
        this.setFlag(FLAG.C, (v & 0x01) !== 0)
        return v >> 1
      }); break
      case 'ROL': this.rmw(acc, ea, (v) => {
        const c = this.flag(FLAG.C) ? 1 : 0
        this.setFlag(FLAG.C, (v & 0x80) !== 0)
        return ((v << 1) | c) & 0xff
      }); break
      case 'ROR': this.rmw(acc, ea, (v) => {
        const c = this.flag(FLAG.C) ? 0x80 : 0
        this.setFlag(FLAG.C, (v & 0x01) !== 0)
        return (v >> 1) | c
      }); break

      // Jumps and subroutines
      case 'JMP': this.pc = ea; break
      case 'JSR':
        this.push16((this.pc - 1) & 0xffff)
        this.pc = ea
        break
      case 'RTS': this.pc = (this.pull16() + 1) & 0xffff; break
      case 'RTI':
        this.p = (this.pull() & ~FLAG.B) | FLAG.U
        this.pc = this.pull16()
        break
      case 'BRK':
        this.pc = (this.pc + 1) & 0xffff // BRK skips a padding byte
        this.push16(this.pc)
        this.push(this.p | FLAG.B | FLAG.U)
        this.p |= FLAG.I
        this.pc = this.read16(0xfffe)
        break

      // Branches
      case 'BPL': this.branch(!this.flag(FLAG.N), ea); break
      case 'BMI': this.branch(this.flag(FLAG.N), ea); break
      case 'BVC': this.branch(!this.flag(FLAG.V), ea); break
      case 'BVS': this.branch(this.flag(FLAG.V), ea); break
      case 'BCC': this.branch(!this.flag(FLAG.C), ea); break
      case 'BCS': this.branch(this.flag(FLAG.C), ea); break
      case 'BNE': this.branch(!this.flag(FLAG.Z), ea); break
      case 'BEQ': this.branch(this.flag(FLAG.Z), ea); break

      // Flags
      case 'CLC': this.setFlag(FLAG.C, false); break
      case 'SEC': this.setFlag(FLAG.C, true); break
      case 'CLI': this.setFlag(FLAG.I, false); break
      case 'SEI': this.setFlag(FLAG.I, true); break
      case 'CLD': this.setFlag(FLAG.D, false); break
      case 'SED': this.setFlag(FLAG.D, true); break
      case 'CLV': this.setFlag(FLAG.V, false); break

      case 'NOP': break
    }

    return this.cycles - start
  }

  // --- helpers -------------------------------------------------------------

  private read(addr: number) {
    return this.bus.read(addr)
  }

  private write(addr: number, value: number) {
    this.bus.write(addr, value)
  }

  private read16(addr: number) {
    return this.read(addr) | (this.read((addr + 1) & 0xffff) << 8)
  }

  private fetch() {
    const v = this.read(this.pc)
    this.pc = (this.pc + 1) & 0xffff
    return v
  }

  private fetch16() {
    const lo = this.fetch()
    return lo | (this.fetch() << 8)
  }

  private push(v: number) {
    this.write(0x100 | this.sp, v)
    this.sp = (this.sp - 1) & 0xff
  }

  private pull() {
    this.sp = (this.sp + 1) & 0xff
    return this.read(0x100 | this.sp)
  }

  private push16(v: number) {
    this.push(v >> 8)
    this.push(v & 0xff)
  }

  private pull16() {
    const lo = this.pull()
    return lo | (this.pull() << 8)
  }

  /** Set N and Z from a value and return it. */
  private nz(v: number) {
    this.setFlag(FLAG.Z, v === 0)
    this.setFlag(FLAG.N, (v & 0x80) !== 0)
    return v
  }

  private rmw(acc: boolean, ea: number, fn: (v: number) => number) {
    if (acc) this.a = this.nz(fn(this.a))
    else this.write(ea, this.nz(fn(this.read(ea))))
  }

  private branch(taken: boolean, target: number) {
    if (!taken) return
    this.cycles += (this.pc & 0xff00) === (target & 0xff00) ? 1 : 2
    this.pc = target
  }

  private compare(reg: number, v: number) {
    const r = (reg - v) & 0xff
    this.setFlag(FLAG.C, reg >= v)
    this.nz(r)
  }

  private adc(v: number) {
    const c = this.flag(FLAG.C) ? 1 : 0
    const bin = this.a + v + c
    if (!this.flag(FLAG.D)) {
      this.setFlag(FLAG.C, bin > 0xff)
      this.setFlag(FLAG.V, (~(this.a ^ v) & (this.a ^ bin) & 0x80) !== 0)
      this.a = this.nz(bin & 0xff)
      return
    }
    // Decimal mode, NMOS behaviour: Z from the binary sum, N/V from the intermediate.
    let lo = (this.a & 0x0f) + (v & 0x0f) + c
    if (lo > 9) lo = ((lo + 6) & 0x0f) + 0x10
    let r = (this.a & 0xf0) + (v & 0xf0) + lo
    this.setFlag(FLAG.Z, (bin & 0xff) === 0)
    this.setFlag(FLAG.N, (r & 0x80) !== 0)
    this.setFlag(FLAG.V, (~(this.a ^ v) & (this.a ^ r) & 0x80) !== 0)
    if (r > 0x9f) r += 0x60
    this.setFlag(FLAG.C, r > 0xff)
    this.a = r & 0xff
  }

  private sbc(v: number) {
    const borrow = this.flag(FLAG.C) ? 0 : 1
    const bin = this.a - v - borrow
    // On the NMOS 6502 all flags come from the binary result, even in decimal mode.
    this.setFlag(FLAG.C, bin >= 0)
    this.setFlag(FLAG.V, ((this.a ^ v) & (this.a ^ bin) & 0x80) !== 0)
    this.nz(bin & 0xff)
    if (!this.flag(FLAG.D)) {
      this.a = bin & 0xff
      return
    }
    let lo = (this.a & 0x0f) - (v & 0x0f) - borrow
    if (lo < 0) lo = ((lo - 6) & 0x0f) - 0x10
    let r = (this.a & 0xf0) - (v & 0xf0) + lo
    if (r < 0) r -= 0x60
    this.a = r & 0xff
  }

  private interrupt(vector: number) {
    this.push16(this.pc)
    this.push((this.p & ~FLAG.B) | FLAG.U)
    this.p |= FLAG.I
    this.pc = this.read16(vector)
    this.cycles += 7
  }
}
