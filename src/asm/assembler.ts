// A small two-pass 6502 assembler with ca65-flavoured syntax.
//
//   label:            global label
//   @loop:            local label, scoped to the previous global label
//   NAME = expr       constant
//   .org expr         set the address (also: * = expr)
//   .byte 1, "hi"     bytes and strings      .word $1234, label
//   .res 16[, fill]   reserve bytes          .asciiz "text"
//   ; comment

import { ENCODE, MODE_SIZE, type Mode } from '../emu/opcodes'
import { evaluate, ExprError, parseExpr, type Expr } from './expr'

export interface AsmError {
  line: number // 1-based
  message: string
}

export interface Segment {
  start: number
  bytes: number[]
}

export interface AsmInstruction {
  line: number
  addr: number
  mnemonic: string
  mode: Mode
}

export interface AsmResult {
  ok: boolean
  errors: AsmError[]
  segments: Segment[]
  /** Address of the first instruction: where execution starts. */
  entry: number
  /** Total number of bytes emitted. */
  size: number
  symbols: Map<string, number>
  /** Instruction start address -> source line (1-based). */
  addrToLine: Map<number, number>
  instructions: AsmInstruction[]
}

export interface AsmOptions {
  origin?: number
  /** Symbols available to every program, e.g. hardware registers. */
  predefined?: Record<string, number>
}

type Operand =
  | { kind: 'none' }
  | { kind: 'acc' }
  | { kind: 'imm' | 'plain' | 'x' | 'y' | 'ind' | 'izx' | 'izy'; expr: Expr }

type DataItem = { str: string } | { expr: Expr }

type Stmt = { line: number } & (
  | { kind: 'label'; name: string }
  | { kind: 'const'; name: string; expr: Expr }
  | { kind: 'org'; expr: Expr }
  | { kind: 'data'; width: 1 | 2; items: DataItem[]; zeroTerminated: boolean }
  | { kind: 'res'; count: Expr; fill?: Expr }
  | { kind: 'insn'; mnemonic: string; operand: Operand; mode?: Mode }
)

class LineError extends Error {}

const hex = (v: number, digits: number) => '$' + v.toString(16).toUpperCase().padStart(digits, '0')

export function assemble(source: string, options: AsmOptions = {}): AsmResult {
  const origin = options.origin ?? 0x0600
  const predefined = options.predefined ?? {}
  const errors: AsmError[] = []
  const stmts = parseSource(source, errors)

  const symbols = new Map<string, number>()
  const lookup = (name: string) => symbols.get(name) ?? predefined[name]
  const tryEval = (expr: Expr, line: number): number | undefined => {
    try {
      return evaluate(expr, lookup)
    } catch (e) {
      if (e instanceof ExprError) errors.push({ line, message: e.message })
      return undefined
    }
  }
  const mustEval = (expr: Expr): number => {
    const v = evaluate(expr, lookup)
    if (v === undefined) throw new LineError(`Unknown symbol in '${exprText(expr)}'`)
    return v
  }

  // --- Pass 1: assign addresses to labels and pick addressing modes. -------
  let pc = origin
  const pendingConsts: Extract<Stmt, { kind: 'const' }>[] = []
  for (const s of stmts) {
    try {
      switch (s.kind) {
        case 'label':
          if (symbols.has(s.name)) throw new LineError(`Label '${s.name}' is already defined`)
          symbols.set(s.name, pc)
          break
        case 'const': {
          if (symbols.has(s.name)) throw new LineError(`Symbol '${s.name}' is already defined`)
          const v = tryEval(s.expr, s.line)
          if (v === undefined) pendingConsts.push(s)
          else symbols.set(s.name, v)
          break
        }
        case 'org':
          pc = mustEval(s.expr)
          break
        case 'data':
          pc += dataSize(s.width, s.items, s.zeroTerminated)
          break
        case 'res':
          pc += mustEval(s.count)
          break
        case 'insn': {
          const value = 'expr' in s.operand ? tryEval(s.operand.expr, s.line) : undefined
          s.mode = chooseMode(s.mnemonic, s.operand, value)
          pc += MODE_SIZE[s.mode]
          break
        }
      }
    } catch (e) {
      if (e instanceof LineError || e instanceof ExprError) errors.push({ line: s.line, message: e.message })
      else throw e
    }
  }

  // Constants that refer to later labels.
  for (let progress = true; progress && pendingConsts.length; ) {
    progress = false
    for (let i = pendingConsts.length - 1; i >= 0; i--) {
      const s = pendingConsts[i]
      const v = tryEval(s.expr, s.line)
      if (v !== undefined) {
        symbols.set(s.name, v)
        pendingConsts.splice(i, 1)
        progress = true
      }
    }
  }
  for (const s of pendingConsts) errors.push({ line: s.line, message: `Unknown symbol in '${exprText(s.expr)}'` })

  // --- Pass 2: emit bytes. ---------------------------------------------------
  const segments: Segment[] = []
  const addrToLine = new Map<number, number>()
  const instructions: AsmInstruction[] = []
  let current: Segment | undefined
  pc = origin
  const emit = (b: number) => {
    if (!current) {
      current = { start: pc, bytes: [] }
      segments.push(current)
    }
    current.bytes.push(b & 0xff)
    pc++
  }

  for (const s of stmts) {
    try {
      switch (s.kind) {
        case 'label':
        case 'const':
          break
        case 'org':
          pc = mustEval(s.expr)
          current = undefined
          break
        case 'data':
          for (const item of s.items) {
            if ('str' in item) {
              for (const ch of item.str) emit(ch.charCodeAt(0))
              continue
            }
            const v = mustEval(item.expr)
            if (s.width === 1) {
              checkRange(v, 0, 255, 'Byte value')
              emit(v)
            } else {
              checkRange(v, 0, 65535, 'Word value')
              emit(v)
              emit(v >> 8)
            }
          }
          if (s.zeroTerminated) emit(0)
          break
        case 'res': {
          const count = mustEval(s.count)
          const fill = s.fill ? mustEval(s.fill) : 0
          for (let i = 0; i < count; i++) emit(fill)
          break
        }
        case 'insn': {
          if (!s.mode) break // pass 1 already reported the error
          const opcode = ENCODE.get(s.mnemonic)!.get(s.mode)!
          const addr = pc
          addrToLine.set(addr, s.line)
          instructions.push({ line: s.line, addr, mnemonic: s.mnemonic, mode: s.mode })
          const size = MODE_SIZE[s.mode]
          let bytes: number[] = []
          if ('expr' in s.operand) {
            const v = mustEval(s.operand.expr)
            bytes = encodeOperand(s.mode, v, addr)
          }
          emit(opcode)
          for (const b of bytes) emit(b)
          if (bytes.length + 1 !== size) throw new Error('internal: operand size mismatch')
          break
        }
      }
    } catch (e) {
      if (e instanceof LineError || e instanceof ExprError) errors.push({ line: s.line, message: e.message })
      else throw e
    }
  }

  // Report each line's first error only, in line order.
  const seen = new Set<number>()
  const uniqueErrors = errors
    .sort((a, b) => a.line - b.line)
    .filter((e) => (seen.has(e.line) ? false : (seen.add(e.line), true)))

  return {
    ok: uniqueErrors.length === 0,
    errors: uniqueErrors,
    segments,
    entry: instructions[0]?.addr ?? origin,
    size: segments.reduce((n, s) => n + s.bytes.length, 0),
    symbols,
    addrToLine,
    instructions,
  }
}

// --- Parsing -----------------------------------------------------------------

function parseSource(source: string, errors: AsmError[]): Stmt[] {
  const stmts: Stmt[] = []
  let scope = ''
  const qualify = (name: string) => (name.startsWith('@') ? scope + name : name)

  source.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1
    let text = stripComment(raw).trim()
    try {
      // Any number of labels at the start of the line.
      for (let m; (m = text.match(/^(@?[A-Za-z_][A-Za-z0-9_]*):/)); ) {
        const name = m[1]
        checkSymbolName(name)
        if (!name.startsWith('@')) scope = name
        else if (!scope) throw new LineError(`Local label '${name}' needs a global label before it`)
        stmts.push({ line, kind: 'label', name: qualify(name) })
        text = text.slice(m[0].length).trim()
      }
      if (!text) return

      let m: RegExpMatchArray | null
      if ((m = text.match(/^\*\s*=\s*(.+)$/))) {
        stmts.push({ line, kind: 'org', expr: parseQualified(m[1], qualify) })
      } else if ((m = text.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/))) {
        checkSymbolName(m[1])
        stmts.push({ line, kind: 'const', name: m[1], expr: parseQualified(m[2], qualify) })
      } else if ((m = text.match(/^\.([A-Za-z]+)\b\s*(.*)$/))) {
        stmts.push(parseDirective(line, m[1].toLowerCase(), m[2], qualify))
      } else if ((m = text.match(/^([A-Za-z]{3})\b\s*(.*)$/))) {
        const mnemonic = m[1].toUpperCase()
        if (!ENCODE.has(mnemonic)) throw new LineError(`Unknown instruction '${m[1]}'`)
        stmts.push({ line, kind: 'insn', mnemonic, operand: parseOperand(mnemonic, m[2].trim(), qualify) })
      } else {
        throw new LineError(`Can't understand '${text}'`)
      }
    } catch (e) {
      if (e instanceof LineError || e instanceof ExprError) errors.push({ line, message: e.message })
      else throw e
    }
  })
  return stmts
}

/** A, X and Y name CPU registers, so ca65 doesn't allow them as symbols. */
function checkSymbolName(name: string) {
  if (/^[axy]$/i.test(name)) {
    throw new LineError(`'${name}' is a register name and can't be used as a symbol`)
  }
}

function parseQualified(src: string, qualify: (name: string) => string): Expr {
  const q = (e: Expr): Expr => {
    switch (e.kind) {
      case 'num': return e
      case 'sym':
        checkSymbolName(e.name)
        return { kind: 'sym', name: qualify(e.name) }
      case 'unary': return { ...e, arg: q(e.arg) }
      case 'binary': return { ...e, left: q(e.left), right: q(e.right) }
    }
  }
  return q(parseExpr(src))
}

function parseDirective(line: number, name: string, args: string, qualify: (n: string) => string): Stmt {
  const parts = splitArgs(args)
  switch (name) {
    case 'org':
      return { line, kind: 'org', expr: parseQualified(args, qualify) }
    case 'byte':
    case 'word':
    case 'asciiz': {
      if (parts.length === 0) throw new LineError(`.${name} needs at least one value`)
      const items: DataItem[] = parts.map((p) => {
        const s = p.match(/^"(.*)"$/)
        if (s) {
          if (name === 'word') throw new LineError('.word does not take strings')
          return { str: s[1] }
        }
        return { expr: parseQualified(p, qualify) }
      })
      return { line, kind: 'data', width: name === 'word' ? 2 : 1, items, zeroTerminated: name === 'asciiz' }
    }
    case 'res':
      if (parts.length < 1 || parts.length > 2) throw new LineError('.res needs a count and an optional fill value')
      return {
        line,
        kind: 'res',
        count: parseQualified(parts[0], qualify),
        fill: parts[1] ? parseQualified(parts[1], qualify) : undefined,
      }
    default:
      throw new LineError(`Unknown directive '.${name}'`)
  }
}

function parseOperand(mnemonic: string, text: string, qualify: (n: string) => string): Operand {
  const e = (s: string) => parseQualified(s, qualify)
  let m: RegExpMatchArray | null
  if (text === '') return { kind: 'none' }
  if (/^a$/i.test(text) && ENCODE.get(mnemonic)!.has('acc')) return { kind: 'acc' }
  if (text.startsWith('#')) return { kind: 'imm', expr: e(text.slice(1)) }
  if ((m = text.match(/^\((.+),\s*x\s*\)$/i))) return { kind: 'izx', expr: e(m[1]) }
  if ((m = text.match(/^\((.+)\)\s*,\s*y$/i))) return { kind: 'izy', expr: e(m[1]) }
  if ((m = text.match(/^\((.+)\)$/)) && ENCODE.get(mnemonic)!.has('ind')) return { kind: 'ind', expr: e(m[1]) }
  if ((m = text.match(/^(.+),\s*x$/i))) return { kind: 'x', expr: e(m[1]) }
  if ((m = text.match(/^(.+),\s*y$/i))) return { kind: 'y', expr: e(m[1]) }
  return { kind: 'plain', expr: e(text) }
}

const MODE_NAMES: Record<Operand['kind'], string> = {
  none: 'no operand',
  acc: 'the accumulator (A)',
  imm: 'immediate values (#)',
  plain: 'this addressing mode',
  x: 'indexing with ,X',
  y: 'indexing with ,Y',
  ind: 'indirect addressing (…)',
  izx: '(zp,X) addressing',
  izy: '(zp),Y addressing',
}

function chooseMode(mnemonic: string, op: Operand, value: number | undefined): Mode {
  const modes = ENCODE.get(mnemonic)!
  const small = value !== undefined && value >= 0 && value <= 0xff
  const pick = (...candidates: (Mode | false)[]): Mode | undefined =>
    candidates.find((c): c is Mode => c !== false && modes.has(c))

  let mode: Mode | undefined
  switch (op.kind) {
    case 'none': mode = pick('imp', 'acc'); break
    case 'acc': mode = pick('acc'); break
    case 'imm': mode = pick('imm'); break
    case 'ind': mode = pick('ind'); break
    case 'izx': mode = pick('izx'); break
    case 'izy': mode = pick('izy'); break
    case 'plain': mode = pick('rel', small && 'zp', 'abs', 'zp'); break
    case 'x': mode = pick(small && 'zpx', 'abx', 'zpx'); break
    case 'y': mode = pick(small && 'zpy', 'aby', 'zpy'); break
  }
  if (mode) return mode
  if (op.kind === 'none') throw new LineError(`${mnemonic} needs an operand`)
  if (modes.size === 1 && modes.has('imp')) throw new LineError(`${mnemonic} takes no operand`)
  throw new LineError(`${mnemonic} does not support ${MODE_NAMES[op.kind]}`)
}

function encodeOperand(mode: Mode, v: number, addr: number): number[] {
  switch (mode) {
    case 'imm':
      checkRange(v, 0, 255, 'Immediate value')
      return [v]
    case 'zp':
    case 'zpx':
    case 'zpy':
    case 'izx':
    case 'izy':
      checkRange(v, 0, 255, 'Zero page address')
      return [v]
    case 'abs':
    case 'abx':
    case 'aby':
    case 'ind':
      checkRange(v, 0, 0xffff, 'Address')
      return [v & 0xff, v >> 8]
    case 'rel': {
      const offset = v - (addr + 2)
      if (offset < -128 || offset > 127) {
        throw new LineError(`Branch target is ${Math.abs(offset)} bytes away; branches reach only -128..+127 (use JMP)`)
      }
      return [offset & 0xff]
    }
    default:
      return []
  }
}

function checkRange(v: number, min: number, max: number, what: string) {
  if (v < min || v > max) {
    const shown = v < 0 ? String(v) : `${v} (${hex(v, v > 0xff ? 4 : 2)})`
    // Like ca65, negative values must be converted explicitly.
    const hint = v < 0 && v >= -128 && max === 255 ? `; write <${v} for its two's complement byte` : ''
    throw new LineError(`${what} ${shown} is out of range ${min}..${max}${hint}`)
  }
}

function dataSize(width: 1 | 2, items: DataItem[], zeroTerminated: boolean) {
  let n = 0
  for (const item of items) n += 'str' in item ? item.str.length : width
  return n + (zeroTerminated ? 1 : 0)
}

/** Remove a trailing ; comment, ignoring semicolons inside "strings" and 'c' literals. */
function stripComment(line: string): string {
  let inString = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') inString = !inString
    else if (!inString && c === "'") i += line[i + 2] === "'" ? 2 : 1
    else if (!inString && c === ';') return line.slice(0, i)
  }
  return line
}

/** Split on top-level commas, keeping "strings" intact. */
function splitArgs(args: string): string[] {
  const parts: string[] = []
  let cur = ''
  let inString = false
  for (const c of args) {
    if (c === '"') inString = !inString
    if (c === ',' && !inString) {
      parts.push(cur.trim())
      cur = ''
    } else cur += c
  }
  if (cur.trim() || parts.length) parts.push(cur.trim())
  return parts
}

function exprText(e: Expr): string {
  switch (e.kind) {
    case 'num': return String(e.value)
    case 'sym': return e.name.replace(/^.*@/, '@')
    case 'unary': return e.op + exprText(e.arg)
    case 'binary': return `${exprText(e.left)}${e.op}${exprText(e.right)}`
  }
}
