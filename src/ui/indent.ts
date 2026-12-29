// Tab and Shift+Tab in the editor: indent or outdent the lines of a selection.

export const INDENT = '    '

export interface TextEdit {
  /** Replace value.slice(from, to) with text. */
  from: number
  to: number
  text: string
  /** The selection afterwards. */
  selStart: number
  selEnd: number
}

/** The lines a selection touches, as [start, end) offsets. A selection that ends at the start of a line leaves that line out. */
function selectedLines(value: string, selStart: number, selEnd: number): [number, number] {
  const start = value.lastIndexOf('\n', selStart - 1) + 1
  const last = selEnd > selStart && value[selEnd - 1] === '\n' ? selEnd - 1 : selEnd
  const nl = value.indexOf('\n', last)
  return [start, nl === -1 ? value.length : nl]
}

/**
 * Tab: with the selection inside one line, put four spaces in its place; over
 * several lines, indent each of them. Shift+Tab: take up to four leading
 * spaces (or one tab) off each selected line. Null when there is nothing to do.
 */
export function indentEdit(value: string, selStart: number, selEnd: number, outdent: boolean): TextEdit | null {
  const [from, to] = selectedLines(value, selStart, selEnd)
  const block = value.slice(from, to)
  const lines = block.split('\n')

  if (!outdent) {
    if (lines.length === 1 || !value.slice(selStart, selEnd).includes('\n')) {
      const pos = selStart + INDENT.length
      return { from: selStart, to: selEnd, text: INDENT, selStart: pos, selEnd: pos }
    }
    return {
      from,
      to,
      text: lines.map((l) => INDENT + l).join('\n'),
      selStart: selStart === from ? from : selStart + INDENT.length,
      selEnd: selEnd + INDENT.length * lines.length,
    }
  }

  const cut = lines.map((l) => (l.startsWith('\t') ? 1 : /^ {0,4}/.exec(l)![0].length))
  const total = cut.reduce((a, b) => a + b, 0)
  if (total === 0) return null
  const start = Math.max(from, selStart - cut[0])
  // The end moves by what was cut before it, but no further back than its own line's start.
  const lastStart = from + lines.slice(0, -1).reduce((a, l) => a + l.length + 1, 0)
  const end = Math.max(start, lastStart - (total - cut.at(-1)!), selEnd - total)
  return {
    from,
    to,
    text: lines.map((l, i) => l.slice(cut[i])).join('\n'),
    selStart: start,
    selEnd: selStart === selEnd ? start : end,
  }
}
