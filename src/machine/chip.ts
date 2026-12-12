// What the machine needs from a memory-mapped chip, and how a chip is described
// to the rest of the app (assemblers, linker, machine).

/** Where the 6502 finds its interrupt handlers. The same for every chip. */
export const VECTORS = { NMI_VECTOR: 0xfffa, IRQ_VECTOR: 0xfffe }

/** One frame at 60 Hz on a 1 MHz CPU. */
export const CYCLES_PER_FRAME = 16667

/** One register, for the register panel and the documentation. */
export interface RegisterInfo {
  name: string
  offset: number
  write: string
  read: string
}

/**
 * A device mapped into one 256-byte page. The machine passes the offset in
 * that page ($00–$FF) to read, peek and write.
 */
export interface Chip {
  /**
   * Called once by the machine, before the first reset, for chips that read or
   * write RAM themselves (like a screen kept in RAM).
   */
  attach?(ram: Uint8Array): void
  /** Called after the machine clears RAM and before it loads the program. */
  reset(): void
  /** Read with side effects (registers that clear or advance when read). */
  read(offset: number): number
  /** Read without side effects, for displays. */
  peek(offset: number): number
  write(offset: number, value: number): void
  /** Advance by the given number of CPU cycles. */
  tick(cycles: number): void
  /** The chip's IRQ output: true while it requests an interrupt. */
  readonly irqLine: boolean
  /** Number of writes per register offset, so the UI can flash written registers. */
  readonly writes: Uint32Array
}

/** Everything the app needs to know about one kind of chip. */
export interface ChipDef<C extends Chip = Chip> {
  /** Short identifier, also the linker config's file name (`<id>.cfg`). */
  id: string
  /** Name shown in the UI, e.g. "Turtle Chip". */
  name: string
  /** First address of the chip's page, e.g. $D000. */
  ioBase: number
  /** Symbols every program can use without defining them. */
  symbols: Record<string, number>
  /** The ld65 configuration for programs on this machine. */
  linkerConfig: string
  create(): C
}
