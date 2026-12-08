import { describe, expect, it } from 'vitest'
import { Cpu } from '../emu/cpu'
import { ENCODE, type Mode } from '../emu/opcodes'
import { branchOffset, branchTarget, resolve } from './address'

const AT = 0x0200

/** Run one instruction with random memory, and return the last address the CPU read. */
function runOne(mnemonic: string, mode: Mode, operand: number, x: number, y: number, mem: Uint8Array) {
  const ram = mem.slice()
  const opcode = ENCODE.get(mnemonic)!.get(mode)!
  ram[AT] = opcode
  ram[AT + 1] = operand & 0xff
  ram[AT + 2] = operand >> 8
  const reads: number[] = []
  const cpu = new Cpu({
    read: (a) => {
      reads.push(a)
      return ram[a]
    },
    write: (a, v) => {
      ram[a] = v
    },
  })
  cpu.pc = AT
  cpu.x = x
  cpu.y = y
  cpu.step()
  return { lastRead: reads[reads.length - 1], pc: cpu.pc }
}

function randomMemory(seed: number) {
  const mem = new Uint8Array(0x10000)
  let s = seed
  for (let i = 0; i < mem.length; i++) {
    s = (s * 1103515245 + 12345) >>> 0
    mem[i] = s >>> 24
  }
  return mem
}

describe('resolve', () => {
  it('finds the same address as the CPU, wraparounds included', () => {
    const mem = randomMemory(42)
    // Keep pointers and operands away from the instruction itself.
    const cases: [Mode, number][] = [
      ['zp', 0x34], ['zpx', 0xf0], ['zpx', 0x10], ['zpy', 0xf8], ['abs', 0x1234],
      ['abx', 0x12f0], ['aby', 0xfff0], ['izx', 0xfe], ['izx', 0x40], ['izy', 0xff], ['izy', 0x80],
    ]
    for (const [mode, operand] of cases) {
      for (const [x, y] of [[0, 0], [0x20, 0x30], [0xff, 0xff]]) {
        const mnemonic = mode === 'zpy' ? 'LDX' : 'LDA'
        const want = resolve(mode, operand, { x, y }, (a) => mem[a]).address
        expect([mode, operand, x, y, runOne(mnemonic, mode, operand, x, y, mem).lastRead]).toEqual([mode, operand, x, y, want])
      }
    }
  })

  it('reproduces the JMP ($xxFF) bug', () => {
    const mem = randomMemory(7)
    for (const operand of [0x1234, 0x12ff]) {
      const want = resolve('ind', operand, { x: 0, y: 0 }, (a) => mem[a])
      expect(runOne('JMP', 'ind', operand, 0, 0, mem).pc).toBe(want.address)
    }
    expect(resolve('ind', 0x12ff, { x: 0, y: 0 }, (a) => mem[a]).steps.join(' ')).toMatch(/\$1200/)
  })
})

describe('branches', () => {
  it('compute offsets and targets like the CPU', () => {
    const mem = new Uint8Array(0x10000)
    for (const target of [AT - 126, AT - 2, AT, AT + 2, AT + 50, AT + 129]) {
      const offset = branchOffset(AT, target)
      expect(offset).not.toBeNull()
      expect(branchTarget(AT, offset!)).toBe(target)
      // BNE is taken when Z is clear, which it is after a fresh start.
      expect(runOne('BNE', 'rel', offset!, 0, 0, mem).pc).toBe(target)
    }
  })

  it('know their reach', () => {
    expect(branchOffset(AT, AT + 2 + 127)).toBe(0x7f)
    expect(branchOffset(AT, AT + 2 + 128)).toBeNull()
    expect(branchOffset(AT, AT + 2 - 128)).toBe(0x80)
    expect(branchOffset(AT, AT + 2 - 129)).toBeNull()
  })
})
