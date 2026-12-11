import { describe, expect, it } from 'vitest'
import { MNEMONIC_GROUPS, MNEMONICS, mnemonicOf } from './mnemonics'
import { OPCODES } from './opcodes'

describe('mnemonics', () => {
  it('explains every instruction the emulator knows', () => {
    const known = new Set(OPCODES.filter((o) => o).map((o) => o!.mnemonic.toUpperCase()))
    expect([...known].sort()).toEqual(Object.keys(MNEMONICS).sort())
  })

  it('puts every instruction in exactly one group', () => {
    const grouped = MNEMONIC_GROUPS.flatMap((g) => g.mnemonics)
    expect(grouped.sort()).toEqual(Object.keys(MNEMONICS).sort())
  })

  it('finds the instruction a snippet starts with', () => {
    expect(mnemonicOf('CLC')).toBe('CLC')
    expect(mnemonicOf('EOR #$FF')).toBe('EOR')
    expect(mnemonicOf('lda signals,x')).toBe('LDA')
    expect(mnemonicOf('PEN')).toBeUndefined()
    expect(mnemonicOf('TURN')).toBeUndefined()
    expect(mnemonicOf('<-8')).toBeUndefined()
    expect(mnemonicOf('ADCX')).toBeUndefined()
  })
})
