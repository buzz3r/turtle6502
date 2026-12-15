import { useEffect, useState } from 'react'
import { emptyProgram, type AsmResult } from '../cc65/program'
import { MODE_NAMES, OPCODES, type Mode } from '../emu/opcodes'
import { assembleProgram } from '../exercises/check'
import { branchOffset, hex2, hex4, resolve } from './address'
import { AddressFlow, ByteBoxes, type ByteBox } from './AddressGraphics'

/** Labels for the operand bytes of each mode. */
function operandLabels(mode: Mode): string[] {
  switch (mode) {
    case 'imm': return ['value']
    case 'zp': case 'zpx': case 'zpy': return ['address']
    case 'izx': case 'izy': return ['pointer']
    case 'rel': return ['offset']
    case 'abs': case 'abx': case 'aby': case 'ind': return ['low byte', 'high byte']
    default: return []
  }
}

// --- Encoding explorer --------------------------------------------------------

export const ENCODING_EXAMPLES = ['nop', 'asl a', 'inc $34', 'lda #$34', 'lda $34', 'lda $1234', 'lda $1234,x', 'lda ($34),y', 'jmp ($0314)']

/** Type an instruction, see its bytes, address mode and timing. */
export function EncodingExplorer({ initial = 'lda $1234,x' }: { initial?: string }) {
  const [text, setText] = useState(initial)
  // ca65 assembles in the background; until it answers, the last result stays.
  const [result, setResult] = useState<AsmResult | null>(null)
  useEffect(() => {
    let cancelled = false
    assembleProgram(`    ${text}\n`).then(
      (r) => !cancelled && setResult(r),
      (e) => !cancelled && setResult(emptyProgram([{ line: 0, message: `ca65 could not be loaded (${e})` }])),
    )
    return () => {
      cancelled = true
    }
  }, [text])
  const bytes = result?.ok ? result.segments.flatMap((s) => s.bytes) : []
  const info = bytes.length ? OPCODES[bytes[0]] : undefined

  let body
  if (!text.trim()) body = <p className="muted">Type an instruction.</p>
  else if (!result) body = <p className="muted">Loading ca65…</p>
  else if (!result.ok) body = <p className="ex-error">{result.errors[0]?.message}</p>
  else if (!info) body = <p className="muted">That's data, not an instruction.</p>
  else {
    const labels = operandLabels(info.mode)
    const boxes: ByteBox[] = [{ value: bytes[0], label: 'opcode', op: true }, ...bytes.slice(1).map((b, i) => ({ value: b, label: labels[i] ?? '' }))]
    const extra =
      info.mode === 'rel'
        ? ' (+1 if the branch is taken, +1 more if it lands in another page)'
        : info.pagePenalty
          ? ' (+1 if the index crosses into the next page)'
          : ''
    body = (
      <>
        <ByteBoxes asm={text.trim()} bytes={boxes} />
        <dl className="ex-facts">
          <dt>Address mode</dt>
          <dd>{MODE_NAMES[info.mode]}</dd>
          <dt>Size</dt>
          <dd>
            {bytes.length} byte{bytes.length === 1 ? '' : 's'}
          </dd>
          <dt>Time</dt>
          <dd>
            {info.cycles} cycles{extra}
          </dd>
        </dl>
      </>
    )
  }

  return (
    <div className="explorer">
      <label className="ex-input">
        <span>Instruction</span>
        <input value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoCapitalize="off" />
      </label>
      <div className="ex-examples">
        {ENCODING_EXAMPLES.map((e) => (
          <button key={e} className={`ex-chip${e === text ? ' is-active' : ''}`} onClick={() => setText(e)}>
            {e}
          </button>
        ))}
      </div>
      {body}
    </div>
  )
}

// --- Branch calculator --------------------------------------------------------

/** Move a branch target and see the offset byte, or that it's out of reach. */
export function BranchExplorer() {
  const at = 0x0640
  const [distance, setDistance] = useState(-12) // target - branch address
  const target = at + distance
  const next = at + 2
  const offset = branchOffset(at, target)
  const rel = target - next

  const W = 640
  const span = 160 // bytes shown on each side
  const xOf = (d: number) => W / 2 + (d / span) * (W / 2 - 20)

  return (
    <div className="explorer branch-explorer">
      <svg viewBox={`0 0 ${W} 120`} role="img" aria-label="Branch reach">
        <rect className="be-reach" x={xOf(2 - 128)} y={30} width={xOf(2 + 127) - xOf(2 - 128)} height={40} rx={4} />
        <line className="be-axis" x1={xOf(-span)} y1={70} x2={xOf(span)} y2={70} />
        {[-128, -64, 0, 64, 127].map((d) => (
          <g key={d}>
            <line className="be-tick" x1={xOf(2 + d)} y1={70} x2={xOf(2 + d)} y2={76} />
            <text className="be-small" x={xOf(2 + d)} y={90} textAnchor="middle">
              {d > 0 ? `+${d}` : d}
            </text>
          </g>
        ))}
        <rect className="be-branch" x={xOf(0)} y={44} width={xOf(2) - xOf(0)} height={26} />
        <text className="be-small" x={xOf(1)} y={40} textAnchor="middle">
          BNE
        </text>
        <text className="be-small" x={xOf(-span) + 4} y={24}>
          reach of a branch: −128 … +127 bytes from the next instruction
        </text>
        <line className={`be-target${offset === null ? ' is-out' : ''}`} x1={xOf(distance)} y1={30} x2={xOf(distance)} y2={70} />
        <circle className={`be-target-dot${offset === null ? ' is-out' : ''}`} cx={xOf(distance)} cy={30} r={6} />
        <text className="be-small" x={xOf(distance)} y={110} textAnchor="middle">
          target {hex4(target)}
        </text>
      </svg>
      <input
        type="range"
        min={-span}
        max={span}
        value={distance}
        onChange={(e) => setDistance(Number(e.target.value))}
        aria-label="Branch target"
      />
      <p className="be-calc">
        target {hex4(target)} − next instruction {hex4(next)} = <b>{rel}</b>{' '}
        {offset === null ? (
          <span className="ex-error">: out of reach. Use a JMP instead.</span>
        ) : (
          <>
            = offset byte <b>{hex2(offset)}</b>
          </>
        )}
      </p>
      {offset !== null && (
        <ByteBoxes
          asm={`bne ${hex4(target)}`}
          bytes={[
            { value: 0xd0, label: 'opcode', op: true },
            { value: offset, label: 'offset' },
          ]}
          note={`at ${hex4(at)}`}
        />
      )}
    </div>
  )
}

// --- Address explorer ------------------------------------------------------------

const MODES: { mode: Mode; operand: number }[] = [
  { mode: 'abs', operand: 0x1234 },
  { mode: 'zp', operand: 0x34 },
  { mode: 'abx', operand: 0x12f0 },
  { mode: 'aby', operand: 0x1230 },
  { mode: 'zpx', operand: 0xf0 },
  { mode: 'ind', operand: 0x0314 },
  { mode: 'izy', operand: 0xc0 },
  { mode: 'izx', operand: 0xc0 },
]

function HexField({ label, value, digits, onChange }: { label: string; value: number; digits: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(value.toString(16).toUpperCase().padStart(digits, '0'))
  return (
    <label className="ex-hex">
      <span>{label}</span>
      <span className="ex-hex-box">
        $
        <input
          value={text}
          maxLength={digits}
          spellCheck={false}
          onChange={(e) => {
            const t = e.target.value.replace(/[^0-9a-f]/gi, '').toUpperCase()
            setText(t)
            if (t) onChange(parseInt(t, 16))
          }}
        />
      </span>
    </label>
  )
}

/** Pick a mode and registers, and follow the CPU from operand to effective address. */
export function AddressExplorer({ modes = MODES.map((m) => m.mode) }: { modes?: Mode[] }) {
  const choices = MODES.filter((m) => modes.includes(m.mode))
  const [mode, setMode] = useState(choices[0].mode)
  const [operand, setOperand] = useState(choices[0].operand)
  const [x, setX] = useState(0x20)
  const [y, setY] = useState(0x03)
  const [lo, setLo] = useState(0x11)
  const [hi, setHi] = useState(0x22)

  // The pointer bytes live wherever this mode reads its pointer.
  const pointerAt = mode === 'ind' ? operand : mode === 'izx' ? (operand + x) & 0xff : operand & 0xff
  const usesPointer = mode === 'ind' || mode === 'izx' || mode === 'izy'
  const hiAt = mode === 'ind' ? (pointerAt & 0xff00) | ((pointerAt + 1) & 0xff) : (pointerAt + 1) & 0xff
  const mem: Record<number, number> = usesPointer ? { [pointerAt]: lo, [hiAt]: hi } : {}
  const r = resolve(mode, operand, { x, y }, (a) => mem[a] ?? 0)
  const usesX = mode === 'abx' || mode === 'zpx' || mode === 'izx'
  const usesY = mode === 'aby' || mode === 'izy'
  const wide = mode === 'abs' || mode === 'abx' || mode === 'aby' || mode === 'ind'

  return (
    <div className="explorer">
      <div className="ex-examples">
        {choices.map((m) => (
          <button
            key={m.mode}
            className={`ex-chip${m.mode === mode ? ' is-active' : ''}`}
            onClick={() => {
              setMode(m.mode)
              setOperand(m.operand)
            }}
          >
            {MODE_NAMES[m.mode]}
          </button>
        ))}
      </div>
      {/* Remount the fields when the mode changes, so they show its example operand. */}
      <div className="ex-fields" key={mode}>
        <HexField label="operand" value={operand} digits={wide ? 4 : 2} onChange={setOperand} />
        {usesX && <HexField label="X" value={x} digits={2} onChange={(v) => setX(v & 0xff)} />}
        {usesY && <HexField label="Y" value={y} digits={2} onChange={(v) => setY(v & 0xff)} />}
        {usesPointer && (
          <>
            <HexField label={`byte at ${hex4(pointerAt)}`} value={lo} digits={2} onChange={(v) => setLo(v & 0xff)} />
            <HexField label={`byte at ${hex4(hiAt)}`} value={hi} digits={2} onChange={(v) => setHi(v & 0xff)} />
          </>
        )}
      </div>
      <AddressFlow mode={mode} operand={operand} x={x} y={y} mem={mem} />
      <ol className="ex-steps">
        {r.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
    </div>
  )
}
