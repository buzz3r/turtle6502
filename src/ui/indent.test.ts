import { describe, expect, it } from 'vitest'
import { indentEdit, type TextEdit } from './indent'

/** Apply the edit; `|` marks the selection (one bar: a cursor, two: a range). */
function run(marked: string, outdent: boolean): string {
  const s = marked.indexOf('|')
  const e = marked.lastIndexOf('|') - (marked.indexOf('|') === marked.lastIndexOf('|') ? 0 : 1)
  const value = marked.replaceAll('|', '')
  const edit: TextEdit | null = indentEdit(value, s, e, outdent)
  if (!edit) return marked
  const out = value.slice(0, edit.from) + edit.text + value.slice(edit.to)
  const marks = edit.selStart === edit.selEnd ? [edit.selStart] : [edit.selStart, edit.selEnd]
  return marks.reverse().reduce((t, m) => t.slice(0, m) + '|' + t.slice(m), out)
}

describe('Tab', () => {
  it('puts four spaces at the cursor', () => {
    expect(run('lda| #1', false)).toBe('lda    | #1')
  })

  it('indents every line of a selection over several lines', () => {
    expect(run('a|b\ncd|\ne', false)).toBe('    a|b\n    cd|\ne')
  })
})

describe('Shift+Tab', () => {
  it('outdents the cursor line by four spaces, wherever the cursor is', () => {
    expect(run('        lda| #1', true)).toBe('    lda| #1')
  })

  it('takes off fewer spaces when there are fewer', () => {
    expect(run('  lda| #1', true)).toBe('lda| #1')
  })

  it('takes off a tab', () => {
    expect(run('\tlda| #1', true)).toBe('lda| #1')
  })

  it('does nothing on a line without indentation', () => {
    expect(run('lda| #1', true)).toBe('lda| #1')
  })

  it('keeps the cursor on the line when it sits inside the indentation', () => {
    expect(run('  |    lda', true)).toBe('|  lda')
  })

  it('outdents every selected line and keeps the selection on them', () => {
    expect(run('    a|b\n  cd\n    e|f\ng', true)).toBe('a|b\ncd\ne|f\ng')
  })

  it('leaves out the line a selection ends at the start of', () => {
    expect(run('|    a\n|    b', true)).toBe('|a\n|    b')
  })
})
