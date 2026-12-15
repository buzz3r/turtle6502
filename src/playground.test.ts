import { describe, expect, it } from 'vitest'
import { assembleProgram } from './exercises/check'
import { CHIPS, type ChipId } from './exercises/chips'
import { baseName, fileNameOf, guessChip, newProject, parseProject, STARTERS } from './playground'

describe('playground', () => {
  it('starts each chip with a program that assembles', async () => {
    for (const id of Object.keys(STARTERS) as ChipId[]) {
      const asm = await assembleProgram(STARTERS[id], CHIPS[id].def)
      expect(asm.errors, id).toEqual([])
      expect(asm.ok, id).toBe(true)
    }
  })

  it('guesses the chip from the registers a file uses', () => {
    expect(guessChip(STARTERS.turtle)).toBe('turtle')
    expect(guessChip(STARTERS.pixel)).toBe('pixel')
    expect(guessChip('    lda #1\n    brk\n')).toBe(null)
    // Names in comments don't count.
    expect(guessChip('; draws with SPR_X\n    sta FORWARD\n')).toBe('turtle')
  })

  it('reads back a stored project and repairs a broken one', () => {
    const project = { name: 'game', chip: 'pixel', source: 'brk\n' }
    expect(parseProject(project)).toEqual(project)
    expect(parseProject(null)).toEqual(newProject())
    expect(parseProject({ chip: 'nope', name: '  ' })).toEqual(newProject())
    expect(parseProject({ chip: 'pixel' })).toEqual(newProject('pixel'))
  })

  it('turns names into file names and back', () => {
    expect(fileNameOf('game')).toBe('game.s')
    expect(fileNameOf('a/b:c')).toBe('a-b-c.s')
    expect(fileNameOf('  ')).toBe('playground.s')
    expect(baseName('game.s')).toBe('game')
    expect(baseName('my.game.asm')).toBe('my.game')
    expect(baseName('.s')).toBe('.s')
    expect(baseName('README')).toBe('README')
  })
})
