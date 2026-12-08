import { useState } from 'react'
import { adc, chain, hex4, toSigned, traceCalls, type CallLine } from './arith'
import { bit, hex2 } from './bits'

// --- Signed byte ----------------------------------------------------------------

/** Click bits to set a byte and see it as unsigned and signed; negate it step by step. */
export function SignedByte({ initial = 0x08 }: { initial?: number }) {
  const start = { a: initial, log: [] as string[] }
  const [{ a, log }, setState] = useState(start)
  const apply = (label: string, f: (a: number) => number) =>
    setState((s) => {
      const next = f(s.a)
      const line = `${label}: ${hex2(s.a)} (${toSigned(s.a)}) → ${hex2(next)} (${toSigned(next)})`
      return { a: next, log: [line, ...s.log].slice(0, 5) }
    })
  const flipBit = (b: number) => setState((s) => ({ ...s, a: s.a ^ (1 << b) }))

  return (
    <div className="bit-playground">
      <div className="bp-row">
        <div className="bp-bits">
          {Array.from({ length: 8 }, (_, i) => 7 - i).map((b) => (
            <button
              key={b}
              className={`bp-bit${bit(a, b) ? ' is-one' : ''}${b === 7 ? ' is-sign' : ''}`}
              onClick={() => flipBit(b)}
              title={b === 7 ? 'Bit 7, the sign: worth −128 when signed. Click to flip' : `Bit ${b} (worth ${1 << b}): click to flip`}
            >
              <small>{b}</small>
              {bit(a, b)}
            </button>
          ))}
        </div>
        <div className="bp-value">
          A = <b>{hex2(a)}</b> = <b>{a}</b> unsigned = <b>{toSigned(a)}</b> signed
          <div className="bp-flags">
            <span className={a & 0x80 ? 'on' : ''} title="N: a copy of bit 7">
              N
            </span>
            <span className={a === 0 ? 'on' : ''}>Z</span>
          </div>
        </div>
      </div>
      <div className="bp-ops">
        <button onClick={() => apply('EOR #$FF', (v) => v ^ 0xff)}>EOR #$FF</button>
        <button onClick={() => apply('CLC, ADC #1', (v) => adc(v, 1, 0).value)}>CLC, ADC #1</button>
        <button onClick={() => apply('negate', (v) => adc(v ^ 0xff, 1, 0).value)}>negate (both)</button>
        <button className="link" onClick={() => setState(start)}>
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

// --- Carry chain ----------------------------------------------------------------

const clamp16 = (v: number) => Math.max(0, Math.min(0xffff, Math.round(v) || 0))

/** Two 16-bit numbers added or subtracted byte by byte, showing the carry between them. */
export function CarryChain({ x: x0 = 248, y: y0 = 36 }: { x?: number; y?: number }) {
  const [op, setOp] = useState<'add' | 'sub'>('add')
  const [x, setX] = useState(x0)
  const [y, setY] = useState(y0)
  const r = chain(op, x, y)
  const mn = op === 'add' ? 'adc' : 'sbc'

  let verdict: string
  if (op === 'add') verdict = r.carry ? `C = 1: the sum, ${x + y}, doesn't fit in 16 bits.` : `C = 0: the sum fits.`
  else verdict = r.carry ? `C = 1: no borrow, so ${x} ≥ ${y}.` : `C = 0: a borrow, so ${x} < ${y} and the result wrapped around.`

  return (
    <div className="explorer carry-chain">
      <div className="ex-fields">
        <label className="ex-hex">
          first number
          <input type="number" min={0} max={65535} value={x} onChange={(e) => setX(clamp16(e.target.valueAsNumber))} />
        </label>
        <div className="ex-examples cc-ops">
          <button className={`ex-chip${op === 'add' ? ' is-active' : ''}`} onClick={() => setOp('add')}>
            + add
          </button>
          <button className={`ex-chip${op === 'sub' ? ' is-active' : ''}`} onClick={() => setOp('sub')}>
            − subtract
          </button>
        </div>
        <label className="ex-hex">
          second number
          <input type="number" min={0} max={65535} value={y} onChange={(e) => setY(clamp16(e.target.valueAsNumber))} />
        </label>
      </div>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Step</th>
            <th>A</th>
            <th>Operand</th>
            <th>C in</th>
            <th>Result</th>
            <th>C out</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>{op === 'add' ? 'clc' : 'sec'}</code>
            </td>
            <td colSpan={5} className="muted">
              {op === 'add' ? 'nothing to carry in yet' : 'no borrow yet'}
            </td>
          </tr>
          {r.steps.map((s) => (
            <tr key={s.index}>
              <td>
                <code>
                  {mn} {s.index ? 'high' : 'low'}
                </code>
              </td>
              <td>{hex2(s.a)}</td>
              <td>{hex2(s.operand)}</td>
              <td className={s.carryIn ? 'cc-one' : undefined}>{s.carryIn}</td>
              <td>{hex2(s.value)}</td>
              <td className={s.carryOut ? 'cc-one' : undefined}>{s.carryOut}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="be-calc">
        Result: {hex4(r.value)} = {r.value}. {verdict}
      </p>
    </div>
  )
}

// --- Call stepper ---------------------------------------------------------------

const CALLS: CallLine[] = [
  { addr: 0x0600, size: 3, label: 'main', text: '    jsr fan', call: 'fan' },
  { addr: 0x0603, size: 1, text: '    brk', end: true },
  { addr: 0x0604, size: 3, label: 'fan', text: '    jsr square', call: 'square' },
  { addr: 0x0607, size: 3, text: '    jsr square', call: 'square' },
  { addr: 0x060a, size: 1, text: '    rts', ret: true },
  { addr: 0x060b, size: 3, label: 'square', text: '    sta FORWARD' },
  { addr: 0x060e, size: 1, text: '    rts', ret: true },
]
const TRACE = traceCalls(CALLS)
const STACK_SHOWN = 6

/** Step through nested JSR and RTS and watch the return addresses on the stack. */
export function CallStepper() {
  const [i, setI] = useState(0)
  const s = TRACE[i]
  const done = i === TRACE.length - 1

  return (
    <div className="explorer call-stepper">
      <div className="cs-grid">
        <pre className="code-block cs-code">
          {CALLS.map((l) => (
            <div key={l.addr} className={l.addr === s.pc ? 'is-current' : undefined}>
              <span className="muted">{hex4(l.addr)} </span>
              {(l.label ? `${l.label}:` : '').padEnd(8)}
              {l.text.trim()}
            </div>
          ))}
        </pre>
        <div>
          <div className="cs-caption">Stack</div>
          <table className="cs-stack">
            <tbody>
              {Array.from({ length: STACK_SHOWN }, (_, k) => 0x1ff - k).map((addr) => {
                const used = addr > 0x100 + s.sp
                const v = s.stack.get(addr)
                return (
                  <tr key={addr} className={used ? 'is-used' : undefined}>
                    <td className="muted">{hex4(addr)}</td>
                    <td>{v === undefined ? '' : hex2(v)}</td>
                    <td className="cs-sp">{addr === 0x100 + s.sp ? '← SP' : ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="be-calc">
        PC = {hex4(s.pc)}, SP = {hex2(s.sp)}. {s.note}
        {done && ' The program is back in main.'}
      </p>
      <div className="bp-ops">
        <button className="primary" onClick={() => setI(i + 1)} disabled={done}>
          Step
        </button>
        <button onClick={() => setI(0)} disabled={i === 0}>
          Start over
        </button>
      </div>
    </div>
  )
}
