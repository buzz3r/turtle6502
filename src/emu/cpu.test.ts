import { describe, expect, it } from 'vitest'
import { runProgram } from '../exercises/check'
import { Cpu, FLAG, type Bus } from './cpu'

const run = async (source: string) => {
  const r = await runProgram(source)
  expect(r.program.errors).toEqual([])
  expect(r.finished).toBe(true)
  return r.machine
}

describe('Cpu', () => {
  it('loads set N and Z', async () => {
    const { cpu } = await run('lda #0\nbrk')
    expect(cpu.flag(FLAG.Z)).toBe(true)
    expect(cpu.flag(FLAG.N)).toBe(false)
    const m2 = await run('lda #$80\nbrk')
    expect(m2.cpu.flag(FLAG.N)).toBe(true)
    expect(m2.cpu.flag(FLAG.Z)).toBe(false)
  })

  it('adds with carry and overflow', async () => {
    let { cpu } = await run('clc\nlda #$ff\nadc #1\nbrk')
    expect(cpu.a).toBe(0)
    expect(cpu.flag(FLAG.C)).toBe(true)
    expect(cpu.flag(FLAG.Z)).toBe(true)
    ;({ cpu } = await run('clc\nlda #$7f\nadc #1\nbrk'))
    expect(cpu.a).toBe(0x80)
    expect(cpu.flag(FLAG.V)).toBe(true)
    ;({ cpu } = await run('sec\nlda #1\nadc #1\nbrk'))
    expect(cpu.a).toBe(3)
  })

  it('does 16-bit addition through the carry', async () => {
    const m = await run(`
      clc
      lda #$ff
      adc #$01
      sta $10
      lda #$12
      adc #$00
      sta $11
      brk`)
    expect(m.ram[0x10]).toBe(0x00)
    expect(m.ram[0x11]).toBe(0x13)
  })

  it('subtracts with borrow', async () => {
    let { cpu } = await run('sec\nlda #5\nsbc #3\nbrk')
    expect(cpu.a).toBe(2)
    expect(cpu.flag(FLAG.C)).toBe(true)
    ;({ cpu } = await run('sec\nlda #3\nsbc #5\nbrk'))
    expect(cpu.a).toBe(0xfe)
    expect(cpu.flag(FLAG.C)).toBe(false)
    ;({ cpu } = await run('clc\nlda #5\nsbc #3\nbrk'))
    expect(cpu.a).toBe(1)
  })

  it('supports decimal mode', async () => {
    let { cpu } = await run('sed\nclc\nlda #$09\nadc #$01\nbrk')
    expect(cpu.a).toBe(0x10)
    ;({ cpu } = await run('sed\nclc\nlda #$99\nadc #$01\nbrk'))
    expect(cpu.a).toBe(0x00)
    expect(cpu.flag(FLAG.C)).toBe(true)
    ;({ cpu } = await run('sed\nsec\nlda #$10\nsbc #$01\nbrk'))
    expect(cpu.a).toBe(0x09)
  })

  it('compares unsigned', async () => {
    let { cpu } = await run('lda #5\ncmp #5\nbrk')
    expect(cpu.flag(FLAG.Z)).toBe(true)
    expect(cpu.flag(FLAG.C)).toBe(true)
    ;({ cpu } = await run('lda #4\ncmp #5\nbrk'))
    expect(cpu.flag(FLAG.C)).toBe(false)
    expect(cpu.flag(FLAG.N)).toBe(true)
  })

  it('shifts and rotates through the carry', async () => {
    const m = await run(`
      lda #$81
      asl a       ; $02, C=1
      sta $10
      lda #$00
      rol a       ; $01
      sta $11
      lda #$01
      lsr a       ; $00, C=1
      ror a       ; $80
      sta $12
      brk`)
    expect([m.ram[0x10], m.ram[0x11], m.ram[0x12]]).toEqual([0x02, 0x01, 0x80])
  })

  it('loops with DEX/BNE', async () => {
    const m = await run('ldx #10\nldy #0\nloop: iny\ndex\nbne loop\nbrk')
    expect(m.cpu.y).toBe(10)
    expect(m.cpu.x).toBe(0)
  })

  it('calls subroutines and returns from the top level', async () => {
    const r = await runProgram('jsr sub\nrts\nsub: lda #42\nrts')
    expect(r.machine.cpu.a).toBe(42)
    expect(r.machine.halted?.reason).toBe('rts')
  })

  it('uses (zp),Y pointers', async () => {
    const m = await run(`
      lda #<data
      sta $fb
      lda #>data
      sta $fc
      ldy #2
      lda ($fb),y
      brk
data: .byte 10, 20, 30`)
    expect(m.cpu.a).toBe(30)
  })

  it('uses (zp,X) pointers', async () => {
    const m = await run(`
      lda #<data
      sta $12
      lda #>data
      sta $13
      ldx #2
      lda ($10,x)
      brk
data: .byte 99`)
    expect(m.cpu.a).toBe(99)
  })

  it('wraps zero page indexing', async () => {
    const m = await run('lda #7\nsta $10\nldx #$20\nlda $f0,x\nbrk')
    expect(m.cpu.a).toBe(7)
  })

  it('reproduces the JMP ($xxFF) page bug', () => {
    const mem = new Uint8Array(0x10000)
    const bus: Bus = { read: (a) => mem[a], write: (a, v) => (mem[a] = v) }
    mem.set([0x6c, 0xff, 0x02], 0x0600) // JMP ($02FF)
    mem[0x02ff] = 0x34
    mem[0x0200] = 0x12 // high byte comes from $0200, not $0300
    mem[0x0300] = 0x99
    const cpu = new Cpu(bus)
    cpu.pc = 0x0600
    cpu.step()
    expect(cpu.pc).toBe(0x1234)
  })

  it('counts cycles, including page crossings and taken branches', () => {
    const mem = new Uint8Array(0x10000)
    const bus: Bus = { read: (a) => mem[a], write: (a, v) => (mem[a] = v) }
    const cpu = new Cpu(bus)
    mem.set([0xbd, 0xff, 0x10], 0x0600) // LDA $10FF,X
    cpu.pc = 0x0600
    cpu.x = 0
    expect(cpu.step()).toBe(4)
    cpu.pc = 0x0600
    cpu.x = 1
    expect(cpu.step()).toBe(5)

    mem.set([0xd0, 0x02], 0x0700) // BNE +2
    cpu.pc = 0x0700
    cpu.setFlag(FLAG.Z, true)
    expect(cpu.step()).toBe(2)
    cpu.pc = 0x0700
    cpu.setFlag(FLAG.Z, false)
    expect(cpu.step()).toBe(3)
  })

  it('handles the stack and status pushes', async () => {
    const m = await run('sec\nphp\nclc\nplp\nlda #5\npha\nlda #0\npla\nbrk')
    expect(m.cpu.flag(FLAG.C)).toBe(true)
    expect(m.cpu.a).toBe(5)
  })

  it('takes an IRQ only when interrupts are enabled', () => {
    const mem = new Uint8Array(0x10000)
    const bus: Bus = { read: (a) => mem[a], write: (a, v) => (mem[a] = v) }
    mem[0xfffe] = 0x00
    mem[0xffff] = 0x80
    const cpu = new Cpu(bus)
    cpu.pc = 0x0600
    expect(cpu.irq()).toBe(false)
    cpu.setFlag(FLAG.I, false)
    expect(cpu.irq()).toBe(true)
    expect(cpu.pc).toBe(0x8000)
    expect(cpu.flag(FLAG.I)).toBe(true)
  })
})
