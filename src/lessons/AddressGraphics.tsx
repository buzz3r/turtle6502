import { Fragment } from 'react'
import type { Mode } from '../emu/opcodes'
import { hex2, hex4, operandText, resolve } from './address'

// --- Instruction bytes -------------------------------------------------------

export interface ByteBox {
  value: number
  label: string
  /** The opcode is drawn differently from the operand bytes. */
  op?: boolean
}

/** An instruction and the bytes it assembles to. */
export function ByteBoxes({ asm, bytes, note }: { asm: string; bytes: ByteBox[]; note?: string }) {
  return (
    <div className="byte-boxes">
      <code className="bb-asm">{asm}</code>
      <span className="bb-arrow">→</span>
      <div className="bb-bytes">
        {bytes.map((b, i) => (
          <div key={i} className={`bb-byte${b.op ? ' is-op' : ''}`}>
            <span className="bb-value">{b.value.toString(16).toUpperCase().padStart(2, '0')}</span>
            <span className="bb-label">{b.label}</span>
          </div>
        ))}
      </div>
      {note && <span className="bb-note">{note}</span>}
    </div>
  )
}

// --- From operand to effective address ---------------------------------------

const MNEMONIC: Partial<Record<Mode, string>> = { zpy: 'LDX', ind: 'JMP' }

interface FlowNode {
  title: string
  main: string
  sub?: string
  kind?: 'instr' | 'pointer' | 'target' | 'value'
}

/**
 * The path from an instruction to the byte it uses: instruction, then any
 * pointer, then the effective address. `mem` holds the bytes to show.
 */
export function AddressFlow({
  mode,
  operand,
  x = 0,
  y = 0,
  mem = {},
}: {
  mode: Mode
  operand: number
  x?: number
  y?: number
  mem?: Record<number, number>
}) {
  const read = (a: number) => mem[a] ?? 0
  const known = (a: number) => (a in mem ? hex2(mem[a]) : '…')
  const r = resolve(mode, operand, { x, y }, read)
  const instr: FlowNode = { title: 'instruction', main: `${MNEMONIC[mode] ?? 'LDA'} ${operandText(mode, operand)}`, kind: 'instr' }
  const target = (a: number): FlowNode =>
    mode === 'ind'
      ? { title: 'jumps to', main: hex4(a), kind: 'target' }
      : { title: 'effective address', main: hex4(a), sub: `holds ${known(a)}`, kind: 'target' }

  const nodes: FlowNode[] = [instr]
  const arrows: string[] = []
  if (mode === 'imm') {
    arrows.push('the value is part of the instruction')
    nodes.push({ title: 'value', main: hex2(operand), kind: 'value' })
  } else if (mode === 'zp' || mode === 'abs') {
    arrows.push('the address is part of the instruction')
    nodes.push(target(r.address!))
  } else if (mode === 'zpx' || mode === 'abx') {
    arrows.push(`+ X (${hex2(x)})`)
    nodes.push(target(r.address!))
  } else if (mode === 'zpy' || mode === 'aby') {
    arrows.push(`+ Y (${hex2(y)})`)
    nodes.push(target(r.address!))
  } else if (mode === 'ind') {
    const hi = (operand & 0xff00) | ((operand + 1) & 0xff)
    arrows.push('read the pointer', 'jump')
    nodes.push(
      { title: 'pointer', main: `${hex4(operand)}: ${known(operand)} ${known(hi)}`, sub: 'low byte, high byte', kind: 'pointer' },
      target(r.address!),
    )
  } else if (mode === 'izx') {
    const p = (operand + x) & 0xff
    arrows.push(`+ X (${hex2(x)}) picks the pointer`, 'read the pointer')
    nodes.push(
      { title: 'pointer in zero page', main: `${hex2(p)}: ${known(p)} ${known((p + 1) & 0xff)}`, sub: 'low byte, high byte', kind: 'pointer' },
      target(r.address!),
    )
  } else if (mode === 'izy') {
    const base = read(operand) | (read((operand + 1) & 0xff) << 8)
    arrows.push('read the pointer', `+ Y (${hex2(y)})`)
    nodes.push(
      {
        title: 'pointer in zero page',
        main: `${hex2(operand)}: ${known(operand)} ${known((operand + 1) & 0xff)}`,
        sub: `points to ${hex4(base)}`,
        kind: 'pointer',
      },
      target(r.address!),
    )
  }

  return (
    <div className="address-flow" role="img" aria-label={r.steps.join(' ')}>
      {nodes.map((n, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <div className="af-arrow">
              <span>{arrows[i - 1]}</span>
            </div>
          )}
          <div className={`af-node is-${n.kind ?? 'instr'}`}>
            <span className="af-title">{n.title}</span>
            <code className="af-main">{n.main}</code>
            {n.sub && <span className="af-sub">{n.sub}</span>}
          </div>
        </Fragment>
      ))}
    </div>
  )
}

// --- Memory as 256 pages -----------------------------------------------------

interface Region {
  from: number
  to: number
  name: string
  cls: string
}

const REGIONS: Region[] = [
  { from: 0x00, to: 0x00, name: 'Zero page: fast, short addresses', cls: 'zp' },
  { from: 0x01, to: 0x01, name: 'Stack (JSR, RTS, PHA …)', cls: 'stack' },
  { from: 0x06, to: 0xcf, name: 'Your program and data, from $0600', cls: 'prog' },
  { from: 0xd0, to: 0xd0, name: 'Turtle Chip registers', cls: 'io' },
  { from: 0xff, to: 0xff, name: 'Start and interrupt addresses', cls: 'vec' },
]

/** The 64 KB address space as a 16 × 16 grid of pages. The high byte picks the page. */
export function PageMap() {
  const size = 26
  const pad = 26
  const regionOf = (page: number) => REGIONS.find((r) => page >= r.from && page <= r.to)
  return (
    <figure className="page-map">
      <svg viewBox={`0 0 ${pad + 16 * size + 4} ${pad + 16 * size + 4}`} role="img" aria-label="Memory map of 256 pages">
        {Array.from({ length: 16 }, (_, i) => (
          <Fragment key={i}>
            <text className="pm-axis" x={pad + i * size + size / 2} y={pad - 8} textAnchor="middle">
              {i.toString(16).toUpperCase()}
            </text>
            <text className="pm-axis" x={pad - 6} y={pad + i * size + size / 2 + 4} textAnchor="end">
              {i.toString(16).toUpperCase()}
            </text>
          </Fragment>
        ))}
        {Array.from({ length: 256 }, (_, page) => {
          const region = regionOf(page)
          return (
            <rect
              key={page}
              className={`pm-page${region ? ` is-${region.cls}` : ''}`}
              x={pad + (page % 16) * size + 1}
              y={pad + Math.floor(page / 16) * size + 1}
              width={size - 2}
              height={size - 2}
              rx={3}
            >
              <title>
                Page {hex2(page)}: {hex4(page << 8)}–{hex4((page << 8) | 0xff)}
                {region ? ` · ${region.name}` : ''}
              </title>
            </rect>
          )
        })}
      </svg>
      <figcaption>
        <ul className="pm-legend">
          {REGIONS.map((r) => (
            <li key={r.cls}>
              <span className={`pm-swatch is-${r.cls}`} />
              <code>
                {hex2(r.from)}
                {r.to !== r.from ? `–${hex2(r.to)}` : ''}
              </code>{' '}
              {r.name}
            </li>
          ))}
        </ul>
        Each square is one page of 256 bytes. The high byte of an address picks the square: row = first hex digit,
        column = second. The low byte picks one of the 256 bytes inside it.
      </figcaption>
    </figure>
  )
}

// --- Zero page wraps around ---------------------------------------------------

/** Zero page drawn as a ring: indexing from base by X goes clockwise and wraps. */
export function ZeroPageRing({ base, x }: { base: number; x: number }) {
  const cx = 130
  const cy = 120
  const R = 86
  const at = (addr: number, r = R) => {
    const a = (addr / 256) * Math.PI * 2 - Math.PI / 2
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }
  }
  const target = (base + x) & 0xff
  const start = at(base, R - 18)
  const end = at(target, R - 18)
  const large = x > 128 ? 1 : 0
  return (
    <figure className="zp-ring">
      <svg viewBox="0 0 460 240" role="img" aria-label={`${hex2(base)} plus X ${hex2(x)} wraps to ${hex2(target)}`}>
        <defs>
          <marker id="zp-ring-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" className="zr-head" />
          </marker>
        </defs>
        <circle className="zr-ring" cx={cx} cy={cy} r={R} />
        {[0x00, 0x40, 0x80, 0xc0].map((a) => {
          const p = at(a, R + 16)
          const t = at(a, R)
          return (
            <Fragment key={a}>
              <circle className="zr-tick" cx={t.x} cy={t.y} r={3} />
              <text className="zr-axis" x={p.x} y={p.y + 4} textAnchor="middle">
                {hex2(a)}
              </text>
            </Fragment>
          )
        })}
        <path
          className="zr-arc"
          d={`M ${start.x} ${start.y} A ${R - 18} ${R - 18} 0 ${large} 1 ${end.x} ${end.y}`}
          markerEnd="url(#zp-ring-head)"
        />
        <circle className="zr-base" cx={at(base).x} cy={at(base).y} r={7} />
        <circle className="zr-target" cx={at(target).x} cy={at(target).y} r={7} />
        <text className="zr-label" x={cx} y={cy - 6} textAnchor="middle">
          zero page
        </text>
        <text className="zr-small" x={cx} y={cy + 12} textAnchor="middle">
          $00–$FF
        </text>

        <text className="zr-key" x={260} y={80}>
          <tspan className="zr-key-base">●</tspan> base {hex2(base)}
        </text>
        <text className="zr-key" x={260} y={106}>
          <tspan className="zr-key-arc">→</tspan> + X = {hex2(x)}
        </text>
        <text className="zr-key" x={260} y={132}>
          <tspan className="zr-key-target">●</tspan> result {hex2(target)}
        </text>
        <text className="zr-small" x={260} y={158}>
          {hex2(base)} + {hex2(x)} = ${(base + x).toString(16).toUpperCase()}
        </text>
        <text className="zr-small" x={260} y={174}>
          {base + x > 0xff ? 'the carry is dropped' : 'no wrap needed'}
        </text>
      </svg>
    </figure>
  )
}

// --- A table of records -------------------------------------------------------

/** A table of fixed-size records, with the index X at the start of each record. */
export function RecordStrip({
  name,
  fields,
  records,
}: {
  name: string
  fields: string[]
  records: number[][]
}) {
  const size = fields.length
  return (
    <figure className="record-strip">
      <div className="rs-grid" style={{ gridTemplateColumns: `repeat(${records.length * size + 1}, minmax(0, 1fr))` }}>
        {records.map((rec, r) =>
          rec.map((v, f) => (
            <div key={`${r}-${f}`} className={`rs-cell is-f${f}${f === 0 ? ' is-first' : ''}`}>
              {f === 0 && <span className="rs-index">X = {r * size}</span>}
              <span className="rs-value">{v}</span>
              <span className="rs-field">{fields[f]}</span>
            </div>
          )),
        )}
        <div className="rs-cell is-end">
          <span className="rs-value">0</span>
          <span className="rs-field">end</span>
        </div>
      </div>
      <figcaption>
        {fields.map((f, i) => (
          <span key={f} className={`rs-key is-f${i}`}>
            <code>
              {name}
              {i ? `+${i}` : ''},x
            </code>{' '}
            = {f}
          </span>
        ))}
      </figcaption>
    </figure>
  )
}
