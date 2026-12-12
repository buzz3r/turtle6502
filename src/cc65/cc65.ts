// Assemble with the real cc65 toolchain (ca65 + ld65, compiled to WebAssembly).

import type { AsmError, AsmInstruction, AsmResult } from '../asm/assembler'
import { OPCODES } from '../emu/opcodes'
import type { ChipDef } from '../machine/chip'
import { TURTLE_CHIP } from '../machine/turtle'
import { runTool } from './emscripten'
import createCa65 from './wasm/ca65.mjs'
import createLd65 from './wasm/ld65.mjs'

export const CC65_VERSION = 'V2.19'
/** Where the linker configs place the CODE segment; execution starts here. */
export const LOAD_ADDRESS = 0x0600

const SOURCE = 'main.s'

export async function assembleWithCa65(source: string, chip: ChipDef = TURTLE_CHIP): Promise<AsmResult> {
  // The chip's registers are predefined on the command line, like the
  // built-in assembler does, so exercises work without an .include.
  const defines = Object.entries(chip.symbols).flatMap(([name, value]) => ['-D', `${name}=$${value.toString(16)}`])

  const asm = await runTool(createCa65, ['-g', ...defines, '-o', 'main.o', SOURCE], { [SOURCE]: source }, ['main.o'])
  if (asm.status !== 0 || !asm.files['main.o']) return failure(parseErrors(asm.output, 'ca65'))

  const cfg = `${chip.id}.cfg`
  const link = await runTool(
    createLd65,
    ['-C', cfg, '-o', 'main.bin', '--dbgfile', 'main.dbg', 'main.o'],
    { [cfg]: chip.linkerConfig, 'main.o': asm.files['main.o'] },
    ['main.bin', 'main.dbg'],
  )
  if (link.status !== 0 || !link.files['main.bin']) return failure(parseErrors(link.output, 'ld65'))

  const bytes = Array.from(link.files['main.bin'])
  const debug = parseDebugInfo(new TextDecoder().decode(link.files['main.dbg']), bytes)
  return {
    ok: true,
    errors: [],
    segments: bytes.length ? [{ start: LOAD_ADDRESS, bytes }] : [],
    entry: LOAD_ADDRESS,
    size: bytes.length,
    ...debug,
  }
}

function failure(errors: AsmError[]): AsmResult {
  return {
    ok: false,
    errors,
    segments: [],
    entry: LOAD_ADDRESS,
    size: 0,
    symbols: new Map(),
    addrToLine: new Map(),
    instructions: [],
  }
}

/**
 * Turn tool output into editor errors. ca65 and ld65 report source positions
 * as `main.s(12): Error: message`; anything else gets line 0 (no line).
 */
export function parseErrors(output: string, tool: string): AsmError[] {
  const errors: AsmError[] = []
  const seenLines = new Set<number>()
  for (const raw of output.split('\n')) {
    const text = raw.trim()
    const located = text.match(/main\.s\((\d+)\): (Error|Warning): (.*)$/)
    if (located) {
      const line = Number(located[1])
      if (located[2] === 'Error' && !seenLines.has(line)) {
        seenLines.add(line)
        errors.push({ line, message: located[3] })
      }
      continue
    }
    const general = text.match(/Error: (.*)$/)
    if (general) errors.push({ line: 0, message: `${tool}: ${general[1]}` })
  }
  if (!errors.length) errors.push({ line: 0, message: output.trim() || `${tool} failed` })
  return errors
}

type DbgRecord = Record<string, string>

function parseDbgFile(text: string): Map<string, DbgRecord[]> {
  const records = new Map<string, DbgRecord[]>()
  for (const line of text.split('\n')) {
    const tab = line.indexOf('\t')
    if (tab < 0) continue
    const kind = line.slice(0, tab)
    const rec: DbgRecord = {}
    for (const m of line.slice(tab + 1).matchAll(/(\w+)=("(?:[^"\\]|\\.)*"|[^,]*)/g)) {
      rec[m[1]] = m[2].startsWith('"') ? m[2].slice(1, -1) : m[2]
    }
    if (!records.has(kind)) records.set(kind, [])
    records.get(kind)!.push(rec)
  }
  return records
}

/**
 * Extract line numbers, instruction addresses and symbols from ld65's debug
 * file. Spans without a `type` are instructions; spans with one are data.
 */
function parseDebugInfo(text: string, bytes: number[]) {
  const dbg = parseDbgFile(text)
  const byId = (kind: string) => new Map((dbg.get(kind) ?? []).map((r) => [r.id, r]))
  const segs = byId('seg')
  const spans = byId('span')
  const sourceFile = (dbg.get('file') ?? []).find((f) => f.name === SOURCE)?.id

  const instructions: AsmInstruction[] = []
  for (const rec of dbg.get('line') ?? []) {
    if (rec.file !== sourceFile || !rec.span) continue
    const line = Number(rec.line)
    for (const spanId of rec.span.split('+')) {
      const span = spans.get(spanId)
      const seg = span && segs.get(span.seg)
      if (!span || !seg || span.type !== undefined) continue
      const addr = Number(seg.start) + Number(span.start)
      const offset = addr - LOAD_ADDRESS
      if (offset < 0 || offset >= bytes.length) continue
      const info = OPCODES[bytes[offset]]
      if (!info) continue
      instructions.push({ line, addr, mnemonic: info.mnemonic, mode: info.mode })
    }
  }
  instructions.sort((a, b) => a.addr - b.addr)
  const addrToLine = new Map(instructions.map((i) => [i.addr, i.line]))

  const symbols = new Map<string, number>()
  for (const sym of dbg.get('sym') ?? []) symbols.set(sym.name, Number(sym.val))
  return { addrToLine, instructions, symbols }
}
