import { useState } from 'react'
import { bit, hex2, shift, type ShiftOp } from './bits'

const OPS: ShiftOp[] = ['ASL', 'LSR', 'ROL', 'ROR']

/** Click bits to change A, then shift and rotate it. */
export function BitPlayground({ initial = 0x2d }: { initial?: number }) {
  const start = { a: initial, c: 0 as 0 | 1, log: [] as string[] }
  const [{ a, c, log }, setState] = useState(start)

  // Updates derive from the previous state, so quick repeated clicks all count.
  const run = (op: ShiftOp) =>
    setState((s) => {
      const r = shift(op, s.a, s.c)
      const line = `${op} A: ${hex2(s.a)} → ${hex2(r.value)}, C = ${r.carry}`
      return { a: r.value, c: r.carry, log: [line, ...s.log].slice(0, 5) }
    })
  const flipBit = (b: number) => setState((s) => ({ ...s, a: s.a ^ (1 << b) }))
  const flipCarry = () => setState((s) => ({ ...s, c: s.c ? 0 : 1 }))
  const signed = a >= 0x80 ? a - 256 : a

  return (
    <div className="bit-playground">
      <div className="bp-row">
        <button className={`bp-carry${c ? ' is-one' : ''}`} onClick={flipCarry} title="Carry flag: click to flip">
          <small>C</small>
          {c}
        </button>
        <div className="bp-bits">
          {Array.from({ length: 8 }, (_, i) => 7 - i).map((b) => (
            <button
              key={b}
              className={`bp-bit${bit(a, b) ? ' is-one' : ''}`}
              onClick={() => flipBit(b)}
              title={`Bit ${b} (worth ${1 << b}): click to flip`}
            >
              <small>{b}</small>
              {bit(a, b)}
            </button>
          ))}
        </div>
        <div className="bp-value">
          A = <b>{hex2(a)}</b> = <b>{a}</b>
          <span className="muted"> (signed {signed})</span>
          <div className="bp-flags">
            <span className={a & 0x80 ? 'on' : ''}>N</span>
            <span className={a === 0 ? 'on' : ''}>Z</span>
            <span className={c ? 'on' : ''}>C</span>
          </div>
        </div>
      </div>
      <div className="bp-ops">
        {OPS.map((op) => (
          <button key={op} onClick={() => run(op)}>
            {op} A
          </button>
        ))}
        <button
          className="link"
          onClick={() => setState(start)}
        >
          reset
        </button>
      </div>
      <ol className="bp-log">
        {log.map((line, i) => (
          <li key={log.length - i}>{line}</li>
        ))}
      </ol>
    </div>
  )
}
