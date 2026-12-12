import type { ReactNode } from 'react'
import { ENCODE } from '../emu/opcodes'
import { PREDEFINED_SYMBOLS } from '../machine/turtle'

const TOKEN =
  /(\s+)|("[^"]*"?)|('.'?)|(@?[A-Za-z_][A-Za-z0-9_]*:)|(\.[A-Za-z]+)|(\$[0-9a-fA-F]+|%[01]+|\d+)|(@?[A-Za-z_][A-Za-z0-9_]*)|(.)/g

/**
 * Syntax-highlight one line of assembly. The output has exactly the input's
 * characters. `symbols` are the chip's registers and constants.
 */
export function highlightLine(line: string, symbols: Record<string, number> = PREDEFINED_SYMBOLS): ReactNode[] {
  let code = line
  let comment = ''
  let inString = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') inString = !inString
    else if (!inString && c === "'") i += line[i + 2] === "'" ? 2 : 1
    else if (!inString && c === ';') {
      code = line.slice(0, i)
      comment = line.slice(i)
      break
    }
  }

  const out: ReactNode[] = []
  let afterComma = false
  for (const m of code.matchAll(TOKEN)) {
    const [text, space, str, chr, label, directive, num, ident] = m
    const k = out.length
    let cls: string | undefined
    if (space) cls = undefined
    else if (str || chr) cls = 'tok-str'
    else if (label) cls = 'tok-label'
    else if (directive) cls = 'tok-dir'
    else if (num) cls = 'tok-num'
    else if (ident) {
      if (ENCODE.has(ident.toUpperCase())) cls = 'tok-op'
      else if (afterComma && /^[xy]$/i.test(ident)) cls = 'tok-reg'
      else if (ident in symbols) cls = 'tok-hw'
      else cls = 'tok-sym'
    } else if (text === '#') cls = 'tok-num'
    if (!space) afterComma = text === ','
    out.push(cls ? <span key={k} className={cls}>{text}</span> : text)
  }
  if (comment) out.push(<span key="c" className="tok-comment">{comment}</span>)
  return out
}
