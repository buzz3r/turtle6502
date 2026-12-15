import { describe, expect, it } from 'vitest'
import { assembleProgram, runProgram } from '../exercises/check'
import { Machine } from './machine'
import { CYCLES_PER_FRAME, IO_BASE, IRQ, TurtleChip } from './turtle'

const FLAGS = 0x14
const ENABLE = 0x13
const TIMER = 0x15

/** Load a program and run it for a number of frames, without needing it to finish. */
async function runFrames(source: string, frames: number) {
  const program = await assembleProgram(source)
  expect(program.errors).toEqual([])
  const machine = new Machine()
  machine.load(program)
  machine.runCycles(frames * CYCLES_PER_FRAME)
  return machine
}

/** Sets the IRQ vector to `handler`, enables the given events and allows interrupts. */
const setup = (events: string) => `
    sei
    lda #<handler
    sta IRQ_VECTOR
    lda #>handler
    sta IRQ_VECTOR+1
    lda #${events}
    sta IRQ_ENABLE
    cli
`

describe('Turtle Chip interrupt registers', () => {
  it('latch the frame event until a 1 is written to its flag', () => {
    const chip = new TurtleChip()
    expect(chip.peek(FLAGS)).toBe(0)
    chip.tick(CYCLES_PER_FRAME)
    expect(chip.peek(FLAGS)).toBe(IRQ.IRQ_FRAME)
    chip.tick(CYCLES_PER_FRAME)
    expect(chip.peek(FLAGS)).toBe(IRQ.IRQ_FRAME) // still one flag, not a count
    chip.write(FLAGS, IRQ.IRQ_KEY) // clearing another flag leaves this one alone
    expect(chip.peek(FLAGS)).toBe(IRQ.IRQ_FRAME)
    chip.write(FLAGS, IRQ.IRQ_FRAME)
    expect(chip.peek(FLAGS)).toBe(0)
  })

  it('set bit 7 of IRQ_FLAGS and the IRQ line only for enabled events', () => {
    const chip = new TurtleChip()
    chip.tick(CYCLES_PER_FRAME)
    expect(chip.irqLine).toBe(false)
    chip.write(ENABLE, IRQ.IRQ_KEY)
    expect(chip.irqLine).toBe(false)
    chip.write(ENABLE, IRQ.IRQ_KEY | IRQ.IRQ_FRAME)
    expect(chip.irqLine).toBe(true)
    expect(chip.peek(FLAGS)).toBe(0x80 | IRQ.IRQ_FRAME)
    expect(chip.peek(ENABLE)).toBe(IRQ.IRQ_KEY | IRQ.IRQ_FRAME)
  })

  it('flag key presses, and keep the key in KEY', () => {
    const chip = new TurtleChip()
    chip.pressKey(0x41)
    expect(chip.peek(FLAGS)).toBe(IRQ.IRQ_KEY)
    expect(chip.read(0x10)).toBe(0x41)
  })

  it('flag a move that runs into the edge, but not one that stays inside', () => {
    const chip = new TurtleChip()
    chip.write(0x00, 50) // forward 50 from the middle: inside
    expect(chip.peek(FLAGS) & IRQ.IRQ_EDGE).toBe(0)
    chip.write(0x00, 200) // runs into the top edge
    expect(chip.peek(FLAGS) & IRQ.IRQ_EDGE).toBe(IRQ.IRQ_EDGE)
  })

  it('count the timer down once per frame and flag it at zero', () => {
    const chip = new TurtleChip()
    chip.write(TIMER, 3)
    chip.tick(2 * CYCLES_PER_FRAME)
    expect(chip.peek(TIMER)).toBe(1)
    expect(chip.peek(FLAGS) & IRQ.IRQ_TIMER).toBe(0)
    chip.tick(CYCLES_PER_FRAME)
    expect(chip.peek(TIMER)).toBe(0)
    expect(chip.peek(FLAGS) & IRQ.IRQ_TIMER).toBe(IRQ.IRQ_TIMER)
    chip.write(FLAGS, IRQ.IRQ_TIMER)
    chip.tick(5 * CYCLES_PER_FRAME) // stopped: no new timer event
    expect(chip.peek(FLAGS) & IRQ.IRQ_TIMER).toBe(0)
  })
})

describe('Interrupts in the machine', () => {
  const counter = `
handler:
    inc count
    lda #IRQ_FRAME
    sta IRQ_FLAGS   ; acknowledge
    rti
count = $10
`

  it('run the IRQ handler once per frame while the main program loops', async () => {
    const m = await runFrames(`${setup('IRQ_FRAME')}\nidle: jmp idle\n${counter}`, 10)
    expect(m.ram[0x10]).toBeGreaterThanOrEqual(9)
    expect(m.ram[0x10]).toBeLessThanOrEqual(10)
    expect(m.interrupts).toBe(m.ram[0x10])
    expect(m.halted).toBeNull()
  })

  it('re-enter the handler at once if it forgets to acknowledge', async () => {
    const forgetful = `${setup('IRQ_FRAME')}\nidle: jmp idle\nhandler:\n    inc $10\n    rti\n`
    const m = await runFrames(forgetful, 3)
    expect(m.interrupts).toBeGreaterThan(1000)
  })

  it('wait while the I flag is set', async () => {
    const masked = `${setup('IRQ_FRAME')}\n    sei\nidle: jmp idle\n${counter}`
    const m = await runFrames(masked, 5)
    expect(m.interrupts).toBe(0)
    expect(m.chip.peek(FLAGS)).toBe(0x80 | IRQ.IRQ_FRAME) // waiting, not lost
  })

  it('return to the interrupted instruction with registers and flags intact', async () => {
    // The main loop counts in X and checks that the carry stays set; the handler changes A and the carry.
    const { machine, finished } = await runProgram(`${setup('IRQ_FRAME')}
    sec
    ldx #0
    ldy #40         ; long enough for a few frames
loop:
    bcc broken      ; the carry must survive every interrupt
    inx
    bne loop
    dey             ; DEY leaves the carry alone
    bne loop
    brk
broken:
    lda #$ee
    sta $11
    brk
handler:
    pha
    clc
    lda #IRQ_FRAME
    sta IRQ_FLAGS
    pla
    rti
`)
    expect(finished).toBe(true)
    expect(machine.interrupts).toBeGreaterThan(2)
    expect(machine.ram[0x11]).toBe(0)
  })

  it('push the exact return address and the flags with B clear', async () => {
    const { machine } = await runProgram(`
    sei
    lda #<handler
    sta IRQ_VECTOR
    lda #>handler
    sta IRQ_VECTOR+1
    lda #IRQ_TIMER
    sta IRQ_ENABLE
    lda #1
    sta TIMER
    cli
wait:
    jmp wait
handler:
    tsx
    lda $0101,x     ; flags
    sta $10
    lda $0102,x     ; return address, low byte
    sta $11
    lda $0103,x     ; return address, high byte
    sta $12
    brk
`)
    const back = machine.ram[0x11] | (machine.ram[0x12] << 8)
    expect(back).toBe(machine.loadedProgram!.symbols.get('wait'))
    expect(machine.ram[0x10] & 0x10).toBe(0) // B clear: a hardware interrupt, not BRK
  })

  it('stop with a clear message when the vector is empty', async () => {
    const m = await runFrames('    lda #IRQ_FRAME\n    sta IRQ_ENABLE\n    cli\nidle: jmp idle\n', 2)
    expect(m.halted?.message).toMatch(/IRQ arrived, but its vector at \$FFFE is empty/)
  })

  it('take an NMI even after SEI, through $FFFA', async () => {
    const program = await assembleProgram(`
    sei
    lda #<nmi
    sta NMI_VECTOR
    lda #>nmi
    sta NMI_VECTOR+1
idle: jmp idle
nmi:
    inc $10
    rti
`)
    const m = new Machine()
    m.load(program)
    m.runCycles(1000)
    m.requestNmi()
    m.runCycles(1000)
    expect(m.ram[0x10]).toBe(1)
    expect(m.cpu.flag(0x04)).toBe(true) // still masked for IRQs
  })

  it('know when a handler is running, and leave it at RTI', async () => {
    const program = await assembleProgram(`${setup('IRQ_FRAME')}\nidle: jmp idle\n${counter}`)
    const m = new Machine()
    m.load(program)
    while (!m.inHandler) m.step()
    expect(m.inHandler).toBe('IRQ')
    expect(m.cpu.pc).toBe(program.symbols.get('handler'))
    while (m.inHandler) m.step()
    expect(m.cpu.pc).toBe(program.symbols.get('idle'))
    expect(m.handlers).toEqual([])
  })

  it('reads IRQ_FLAGS as $D014', () => {
    expect(IO_BASE + FLAGS).toBe(0xd014)
  })
})
