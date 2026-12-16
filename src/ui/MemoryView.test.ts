import { describe, expect, it } from 'vitest'
import { resolveAddress } from './MemoryView'

const symbols = new Map([
  ['plan', 0x0634],
  ['vector', 0x30],
  ['add', 0x0700],
])

describe('resolveAddress', () => {
  it('reads hex addresses', () => {
    expect(resolveAddress('$0612', symbols)).toBe(0x0612)
    expect(resolveAddress('0x612', symbols)).toBe(0x0612)
    expect(resolveAddress('d000', symbols)).toBe(0xd000)
  })

  it('reads labels, with an offset', () => {
    expect(resolveAddress('plan', symbols)).toBe(0x0634)
    expect(resolveAddress(' plan + 2 ', symbols)).toBe(0x0636)
    expect(resolveAddress('plan+$10', symbols)).toBe(0x0644)
    expect(resolveAddress('vector-1', symbols)).toBe(0x2f)
  })

  it('prefers a label over hex digits', () => {
    expect(resolveAddress('add', symbols)).toBe(0x0700)
    expect(resolveAddress('$add', symbols)).toBe(0x0add)
  })

  it('rejects unknown names and out-of-range addresses', () => {
    expect(resolveAddress('nope', symbols)).toBeNull()
    expect(resolveAddress('$10000', symbols)).toBeNull()
    expect(resolveAddress('vector-$40', symbols)).toBeNull()
  })
})
