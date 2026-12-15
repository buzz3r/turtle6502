import { describe, expect, it } from 'vitest'
import { assembleProgram } from '../exercises/check'
import type { Chip, ChipDef } from './chip'
import { Machine } from './machine'
import { IO_BASE, TURTLE_CHIP, TurtleChip } from './turtle'

/** A minimal chip: a latch at offset 0, a read counter at 1, and an IRQ line you raise by writing to 2. */
class LatchChip implements Chip {
  latch = 0
  reads = 0
  cycles = 0
  irq = false
  readonly writes = new Uint32Array(256)
  reset() {
    this.latch = this.reads = this.cycles = 0
    this.irq = false
    this.writes.fill(0)
  }
  read(offset: number) {
    if (offset === 1) return ++this.reads
    return this.peek(offset)
  }
  peek(offset: number) {
    return offset === 0 ? this.latch : offset === 1 ? this.reads : 0
  }
  write(offset: number, value: number) {
    this.writes[offset]++
    if (offset === 0) this.latch = value
    if (offset === 2) this.irq = value !== 0
  }
  tick(cycles: number) {
    this.cycles += cycles
  }
  get irqLine() {
    return this.irq
  }
}

const LATCH: ChipDef<LatchChip> = {
  id: 'latch',
  name: 'Latch',
  ioBase: 0xc000,
  symbols: { LATCH: 0xc000, COUNT: 0xc001, RAISE: 0xc002 },
  linkerConfig: TURTLE_CHIP.linkerConfig,
  create: () => new LatchChip(),
}

const run = async (source: string) => {
  const m = new Machine(LATCH)
  m.load(await assembleProgram(source, LATCH))
  m.runCycles(10_000)
  return m
}

describe('Machine with another chip', () => {
  it('uses the Turtle Chip by default', () => {
    const m = new Machine()
    expect(m.chip).toBeInstanceOf(TurtleChip)
    expect(m.def).toBe(TURTLE_CHIP)
  })

  it("routes the chip's page to the chip and everything else to RAM", async () => {
    const m = await run('lda #42\nsta LATCH\nlda #7\nsta $D000\nbrk')
    expect(m.chip.latch).toBe(42)
    expect(m.ram[0xc000]).toBe(0)
    expect(m.ram[IO_BASE]).toBe(7) // $D000 is plain RAM here
    expect(m.peek(0xc000)).toBe(42)
  })

  it('reads with side effects for the CPU, without them for peek', async () => {
    const m = await run('lda COUNT\nlda COUNT\nsta $10\nbrk')
    expect(m.ram[0x10]).toBe(2)
    expect(m.peek(0xc001)).toBe(2)
    expect(m.chip.reads).toBe(2)
  })

  it('ticks the chip and resets it with the machine', async () => {
    const m = await run('nop\nnop\nbrk')
    expect(m.chip.cycles).toBe(m.cpu.cycles)
    m.reset()
    expect(m.chip.cycles).toBe(0)
  })

  it("takes an IRQ from the chip's IRQ line", async () => {
    const src = `
    lda #<handler
    sta IRQ_VECTOR
    lda #>handler
    sta IRQ_VECTOR+1
    cli
    lda #1
    sta RAISE
    brk
handler:
    lda #0
    sta RAISE
    lda #99
    sta LATCH
    rti`
    const m = new Machine(LATCH)
    m.load(await assembleProgram(src, { ...LATCH, symbols: { ...LATCH.symbols, IRQ_VECTOR: 0xfffe } }))
    m.runCycles(10_000)
    expect(m.interrupts).toBe(1)
    expect(m.chip.latch).toBe(99)
  })
})
