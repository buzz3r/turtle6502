// Expression parsing and evaluation for the assembler.
//
// Supported: $hex, %binary, decimal, 'c' character literals, symbols
// (including @local labels), parentheses, unary - ~ < (low byte) > (high byte),
// and binary * / + - << >> & ^ |  (C-like precedence).

export type Expr =
  | { kind: 'num'; value: number }
  | { kind: 'sym'; name: string }
  | { kind: 'unary'; op: string; arg: Expr }
  | { kind: 'binary'; op: string; left: Expr; right: Expr }

export class ExprError extends Error {}

type Token = { t: 'num'; v: number } | { t: 'sym'; v: string } | { t: 'op'; v: string }

function tokenize(src: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (c === ' ' || c === '\t') {
      i++
      continue
    }
    let m: RegExpMatchArray | null
    const rest = src.slice(i)
    if ((m = rest.match(/^\$([0-9a-fA-F]+)/))) {
      tokens.push({ t: 'num', v: parseInt(m[1], 16) })
    } else if ((m = rest.match(/^%([01]+)/))) {
      tokens.push({ t: 'num', v: parseInt(m[1], 2) })
    } else if ((m = rest.match(/^[0-9]+/))) {
      tokens.push({ t: 'num', v: parseInt(m[0], 10) })
    } else if ((m = rest.match(/^'(.)'?/))) {
      tokens.push({ t: 'num', v: m[1].charCodeAt(0) })
    } else if ((m = rest.match(/^@?[A-Za-z_][A-Za-z0-9_]*/))) {
      tokens.push({ t: 'sym', v: m[0] })
    } else if ((m = rest.match(/^(<<|>>|[-+*/&|^~<>()])/))) {
      tokens.push({ t: 'op', v: m[0] })
    } else {
      throw new ExprError(`Unexpected character '${c}' in expression`)
    }
    i += m[0].length
  }
  return tokens
}

const BINARY_LEVELS: string[][] = [['|'], ['^'], ['&'], ['<<', '>>'], ['+', '-'], ['*', '/']]

export function parseExpr(src: string): Expr {
  const tokens = tokenize(src)
  if (tokens.length === 0) throw new ExprError('Missing expression')
  let pos = 0

  const peekOp = () => {
    const tok = tokens[pos]
    return tok && tok.t === 'op' ? tok.v : undefined
  }

  const parseLevel = (level: number): Expr => {
    if (level === BINARY_LEVELS.length) return parseUnary()
    let left = parseLevel(level + 1)
    for (;;) {
      const op = peekOp()
      if (!op || !BINARY_LEVELS[level].includes(op)) return left
      pos++
      left = { kind: 'binary', op, left, right: parseLevel(level + 1) }
    }
  }

  const parseUnary = (): Expr => {
    const op = peekOp()
    if (op === '-' || op === '~' || op === '<' || op === '>' || op === '+') {
      pos++
      return { kind: 'unary', op, arg: parseUnary() }
    }
    return parsePrimary()
  }

  const parsePrimary = (): Expr => {
    const tok = tokens[pos++]
    if (!tok) throw new ExprError('Unexpected end of expression')
    if (tok.t === 'num') return { kind: 'num', value: tok.v }
    if (tok.t === 'sym') return { kind: 'sym', name: tok.v }
    if (tok.v === '(') {
      const inner = parseLevel(0)
      if (peekOp() !== ')') throw new ExprError("Missing ')'")
      pos++
      return inner
    }
    throw new ExprError(`Unexpected '${tok.v}' in expression`)
  }

  const expr = parseLevel(0)
  if (pos < tokens.length) {
    const tok = tokens[pos]
    throw new ExprError(`Unexpected '${tok.v}' in expression`)
  }
  return expr
}

/**
 * Evaluate an expression. Returns undefined if a symbol is not (yet) known.
 * `lookup` resolves symbol names to values.
 */
export function evaluate(expr: Expr, lookup: (name: string) => number | undefined): number | undefined {
  switch (expr.kind) {
    case 'num':
      return expr.value
    case 'sym':
      return lookup(expr.name)
    case 'unary': {
      const v = evaluate(expr.arg, lookup)
      if (v === undefined) return undefined
      switch (expr.op) {
        case '-': return -v
        case '+': return v
        case '~': return ~v
        case '<': return v & 0xff
        case '>': return (v >> 8) & 0xff
      }
      return undefined
    }
    case 'binary': {
      const l = evaluate(expr.left, lookup)
      const r = evaluate(expr.right, lookup)
      if (l === undefined || r === undefined) return undefined
      switch (expr.op) {
        case '+': return l + r
        case '-': return l - r
        case '*': return l * r
        case '/':
          if (r === 0) throw new ExprError('Division by zero')
          return Math.trunc(l / r)
        case '&': return l & r
        case '|': return l | r
        case '^': return l ^ r
        case '<<': return l << r
        case '>>': return l >> r
      }
      return undefined
    }
  }
}

/** All symbol names an expression refers to. */
export function symbolsIn(expr: Expr, out: string[] = []): string[] {
  if (expr.kind === 'sym') out.push(expr.name)
  else if (expr.kind === 'unary') symbolsIn(expr.arg, out)
  else if (expr.kind === 'binary') {
    symbolsIn(expr.left, out)
    symbolsIn(expr.right, out)
  }
  return out
}
