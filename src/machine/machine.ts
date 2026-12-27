import type { AsmResult } from '../cc65/program'
import { Cpu, FLAG, IllegalOpcodeError, type Bus } from '../emu/cpu'
import { VECTORS, type Chip, type ChipDef } from './chip'
import { TURTLE_CHIP, type TurtleChip } from './turtle'

const { IRQ_VECTOR, NMI_VECTOR } = VECTORS

/** Address of a BRK the program returns to when its final RTS runs. */
export const RETURN_TRAP = 0xfff0

export type HaltReason = 'brk' | 'rts' | 'illegal'

export type InterruptKind = 'IRQ' | 'NMI'

const RTI = 0x40

export interface Halt {
  reason: HaltReason
  message: string
}

/**
 * The whole computer: 64 KB of RAM, a 6502 and a chip in one page of the
 * address space (by default the Turtle Chip at $D000).
 * A BRK instruction (or an RTS from the top level) stops the machine.
 * The chip's IRQ line goes to the CPU's IRQ input; the program sets
 * the vectors at $FFFE (IRQ) and $FFFA (NMI) itself.
 */
export class Machine<C extends Chip = TurtleChip> implements Bus {
  readonly ram = new Uint8Array(0x10000)
  readonly def: ChipDef<C>
  readonly chip: C
  /** The chip's page: addresses with this high byte go to the chip. */
  private readonly ioBase: number
  readonly cpu = new Cpu(this)
  halted: Halt | null = null
  instructions = 0
  /** Interrupts taken (IRQ and NMI) since reset. */
  interrupts = 0
  /** The handlers currently running, innermost last. RTI leaves the innermost. */
  readonly handlers: InterruptKind[] = []
  /** An NMI waits to be taken before the next instruction. */
  private nmiPending = false
  /** Set to 1 when a zero page byte is written; the UI clears it. */
  readonly zpDirty = new Uint8Array(256)
  /** Set to 1 when any RAM byte is written; the memory view clears it. */
  readonly ramDirty = new Uint8Array(0x10000)
  private program: AsmResult | null = null

  constructor(def?: ChipDef<C>) {
    // Without a definition, C is the default TurtleChip.
    this.def = def ?? (TURTLE_CHIP as unknown as ChipDef<C>)
    this.chip = this.def.create()
    this.chip.attach?.(this.ram)
    this.ioBase = this.def.ioBase & 0xff00
  }

  load(program: AsmResult) {
    this.program = program
    this.reset()
  }

  reset() {
    this.ram.fill(0)
    this.chip.reset()
    this.zpDirty.fill(0)
    this.ramDirty.fill(0)
    this.halted = null
    this.instructions = 0
    this.interrupts = 0
    this.handlers.length = 0
    this.nmiPending = false
    const entry = this.program?.entry ?? 0x0600
    for (const seg of this.program?.segments ?? []) this.ram.set(seg.bytes, seg.start)
    this.ram[0xfffc] = entry & 0xff
    this.ram[0xfffd] = entry >> 8
    this.ram[RETURN_TRAP] = 0x00 // BRK
    this.cpu.reset()
    this.cpu.sp = 0xff
    // Push a return address so a final RTS lands on the BRK trap.
    const ret = RETURN_TRAP - 1
    this.ram[0x1ff] = ret >> 8
    this.ram[0x1fe] = ret & 0xff
    this.cpu.sp = 0xfd
  }

  read(addr: number): number {
    if ((addr & 0xff00) === this.ioBase) return this.chip.read(addr & 0xff)
    return this.ram[addr]
  }

  /** Read without side effects, for displays. */
  peek(addr: number): number {
    if ((addr & 0xff00) === this.ioBase) return this.chip.peek(addr & 0xff)
    return this.ram[addr]
  }

  write(addr: number, value: number) {
    if ((addr & 0xff00) === this.ioBase) {
      this.chip.write(addr & 0xff, value)
      return
    }
    this.ram[addr] = value
    this.ramDirty[addr] = 1
    if (addr < 0x100) this.zpDirty[addr] = 1
  }

  /** Raise the NMI line, like the Escape key does. The NMI can't be masked with SEI. */
  requestNmi() {
    this.nmiPending = true
  }

  /**
   * Execute one instruction, or enter an interrupt handler if an interrupt is
   * waiting. Returns false if the machine is (now) halted.
   */
  step(): boolean {
    if (this.halted) return false
    if (this.nmiPending) {
      this.nmiPending = false
      return this.takeInterrupt('NMI', NMI_VECTOR, () => (this.cpu.nmi(), true))
    }
    if (this.irqWaiting) return this.takeInterrupt('IRQ', IRQ_VECTOR, () => this.cpu.irq())
    const pc = this.cpu.pc
    if (this.ram[pc] === 0x00) {
      this.halted =
        pc === RETURN_TRAP
          ? { reason: 'rts', message: 'Program finished (RTS).' }
          : { reason: 'brk', message: `Program finished (BRK at $${pc.toString(16).toUpperCase().padStart(4, '0')}).` }
      return false
    }
    try {
      const isRti = this.ram[pc] === RTI
      const cycles = this.cpu.step()
      this.chip.tick(cycles)
      this.instructions++
      if (isRti) this.handlers.pop()
      return true
    } catch (e) {
      if (e instanceof IllegalOpcodeError) {
        this.halted = { reason: 'illegal', message: `${e.message}. Did the program run into data?` }
        return false
      }
      throw e
    }
  }

  /** The kind of interrupt handler running right now, or null in the main program. */
  get inHandler(): InterruptKind | null {
    return this.handlers.at(-1) ?? null
  }

  private takeInterrupt(kind: InterruptKind, vector: number, enter: () => boolean): boolean {
    if (this.ram[vector] === 0 && this.ram[vector + 1] === 0) {
      const at = '$' + vector.toString(16).toUpperCase()
      this.halted = {
        reason: 'illegal',
        message: `An ${kind} arrived, but its vector at ${at} is empty. Store your handler's address there first.`,
      }
      return false
    }
    const before = this.cpu.cycles
    if (!enter()) return true
    this.chip.tick(this.cpu.cycles - before)
    this.interrupts++
    this.handlers.push(kind)
    // A handler that never returns (stuck re-entering) mustn't grow this forever.
    if (this.handlers.length > 64) this.handlers.shift()
    return true
  }

  /** Run until halted or until at least `cycles` more cycles have been used. */
  runCycles(cycles: number): boolean {
    const end = this.cpu.cycles + cycles
    while (this.cpu.cycles < end) if (!this.step()) return false
    return true
  }

  /**
   * Run until halted, until the next instruction is at one of `breakpoints`,
   * or until the limit is used up. A breakpoint stops the machine when its
   * instruction is about to run, not when an interrupt is taken first. With
   * `resume`, the instruction at the current PC runs even if it has a
   * breakpoint, so running on from a breakpoint gets past it.
   */
  run(
    limit: { cycles: number } | { instructions: number },
    breakpoints: ReadonlySet<number>,
    resume = false,
  ): 'halt' | 'break' | 'limit' {
    const endCycles = 'cycles' in limit ? this.cpu.cycles + limit.cycles : Infinity
    let left = 'instructions' in limit ? limit.instructions : Infinity
    /** The breakpoint being resumed from, until its instruction has run. */
    let skip = resume ? this.cpu.pc : -1
    while (left > 0 && this.cpu.cycles < endCycles) {
      if (this.halted) return 'halt'
      const interrupt = this.nmiPending || this.irqWaiting
      if (!interrupt && this.cpu.pc !== skip && breakpoints.has(this.cpu.pc)) return 'break'
      if (!interrupt) skip = -1
      if (!this.step()) return 'halt'
      left--
    }
    return this.halted ? 'halt' : 'limit'
  }

  /** The next step enters the IRQ handler instead of running an instruction. */
  private get irqWaiting(): boolean {
    return this.chip.irqLine && !this.cpu.flag(FLAG.I)
  }

  /** The program currently loaded. */
  get loadedProgram(): AsmResult | null {
    return this.program
  }

  /** The source line of the instruction at the current PC, if known. */
  get currentLine(): number | undefined {
    return this.program?.addrToLine.get(this.cpu.pc)
  }
}
