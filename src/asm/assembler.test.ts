import { describe, expect, it } from 'vitest'
import { assemble } from './assembler'

const bytes = (source: string, predefined?: Record<string, number>) => {
  const r = assemble(source, { predefined })
  expect(r.errors).toEqual([])
  return r.segments.flatMap((s) => s.bytes)
}

const errorOf = (source: string) => {
  const r = assemble(source)
  expect(r.ok).toBe(false)
  return r.errors[0]
}

describe('assemble', () => {
  it('encodes every addressing mode', () => {
    expect(bytes('lda #$10')).toEqual([0xa9, 0x10])
    expect(bytes('lda $10')).toEqual([0xa5, 0x10])
    expect(bytes('lda $10,x')).toEqual([0xb5, 0x10])
    expect(bytes('ldx $10,y')).toEqual([0xb6, 0x10])
    expect(bytes('lda $1234')).toEqual([0xad, 0x34, 0x12])
    expect(bytes('lda $1234,X')).toEqual([0xbd, 0x34, 0x12])
    expect(bytes('lda $1234,y')).toEqual([0xb9, 0x34, 0x12])
    expect(bytes('lda $10,y')).toEqual([0xb9, 0x10, 0x00]) // no zp,Y for LDA
    expect(bytes('jmp ($1234)')).toEqual([0x6c, 0x34, 0x12])
    expect(bytes('lda ($10,x)')).toEqual([0xa1, 0x10])
    expect(bytes('lda ($10),y')).toEqual([0xb1, 0x10])
    expect(bytes('asl a')).toEqual([0x0a])
    expect(bytes('asl')).toEqual([0x0a])
    expect(bytes('clc')).toEqual([0x18])
  })

  it('rejects negative bytes like ca65, with a hint', () => {
    for (const src of ['.byte -8', 'lda #-8', '.word -1']) {
      expect(assemble(src).errors[0].message).toMatch(/out of range/)
    }
    expect(assemble('.byte -8').errors[0].message).toMatch('write <-8')
  })

  it('parses number formats and operators', () => {
    expect(bytes('.byte $ff, %101, 10, \'A\', <-1')).toEqual([0xff, 5, 10, 65, 0xff])
    expect(bytes('.byte <$1234, >$1234, 2+3*4, (2+3)*4, 1<<4')).toEqual([0x34, 0x12, 14, 20, 16])
    expect(bytes('.word $1234, 300')).toEqual([0x34, 0x12, 0x2c, 0x01])
  })

  it('handles strings, .asciiz and .res', () => {
    expect(bytes('.byte "Hi; there", 0')).toEqual([...'Hi; there'].map((c) => c.charCodeAt(0)).concat(0))
    expect(bytes('.asciiz "ok"')).toEqual([111, 107, 0])
    expect(bytes('.res 3\n.res 2, $ea')).toEqual([0, 0, 0, 0xea, 0xea])
  })

  it('resolves labels, forward references and branches', () => {
    const r = assemble('start: ldx #3\nloop: dex\nbne loop\njmp end\nend: brk')
    expect(r.errors).toEqual([])
    expect(r.entry).toBe(0x0600)
    expect(r.symbols.get('loop')).toBe(0x0602)
    expect(r.segments[0].bytes).toEqual([0xa2, 0x03, 0xca, 0xd0, 0xfd, 0x4c, 0x08, 0x06, 0x00])
    expect(r.addrToLine.get(0x0602)).toBe(2)
  })

  it('scopes local labels to the previous global label', () => {
    const r = assemble('a1:\n@l: dex\nbne @l\nb1:\n@l: dey\nbne @l\njmp a1')
    expect(r.errors).toEqual([])
    expect(r.symbols.get('a1@l')).toBe(0x0600)
    expect(r.symbols.get('b1@l')).toBe(0x0603)
  })

  it('uses constants, including forward ones, and chooses zero page', () => {
    expect(bytes('ptr = $fb\nlda ptr')).toEqual([0xa5, 0xfb])
    expect(bytes('lda later\nlater = $10')).toEqual([0xad, 0x10, 0x00]) // unknown in pass 1 -> absolute
    expect(bytes('lda #N\nN = 5')).toEqual([0xa9, 5])
  })

  it('uses predefined symbols, which programs may redefine', () => {
    expect(bytes('sta FORWARD', { FORWARD: 0xd000 })).toEqual([0x8d, 0x00, 0xd0])
    expect(bytes('FORWARD = $10\nsta FORWARD', { FORWARD: 0xd000 })).toEqual([0x85, 0x10])
  })

  it('supports .org and * =', () => {
    const r = assemble('.org $0800\nnop\n* = $0900\nnop')
    expect(r.segments).toEqual([
      { start: 0x0800, bytes: [0xea] },
      { start: 0x0900, bytes: [0xea] },
    ])
    expect(r.entry).toBe(0x0800)
  })

  it('starts at the first instruction, even after data', () => {
    const r = assemble('table: .byte 1, 2\nmain: nop')
    expect(r.entry).toBe(0x0602)
  })

  it('reports helpful errors with line numbers', () => {
    expect(errorOf('nop\nfoo #1')).toEqual({ line: 2, message: "Unknown instruction 'foo'" })
    expect(errorOf('lda #256').message).toMatch(/out of range/)
    expect(errorOf('lda missing').message).toMatch(/Unknown symbol/)
    expect(errorOf('sta #5').message).toMatch(/does not support immediate/)
    expect(errorOf('clc #1').message).toMatch(/takes no operand/)
    expect(errorOf('dup: nop\ndup: nop')).toEqual({ line: 2, message: "Label 'dup' is already defined" })
    expect(errorOf('sta Y').message).toMatch(/'Y' is a register name/)
    expect(errorOf('x: nop').message).toMatch(/'x' is a register name/)
    expect(errorOf('a = 5').message).toMatch(/'a' is a register name/)
    expect(errorOf('@l: nop').message).toMatch(/needs a global label/)
    expect(errorOf('.foo 1').message).toMatch(/Unknown directive/)
  })

  it('rejects branches that are too far', () => {
    const e = errorOf('beq far\n.res 200\nfar: nop')
    expect(e.line).toBe(1)
    expect(e.message).toMatch(/branches reach only/)
  })

  it('collects errors from several lines', () => {
    const r = assemble('foo\nlda #1\nbar')
    expect(r.errors.map((e) => e.line)).toEqual([1, 3])
  })
})
