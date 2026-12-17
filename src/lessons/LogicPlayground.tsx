import { useState } from 'react'
import { bin8, bit, bitTest, hex2, logic, type LogicOp } from './bits'

type Op = LogicOp | 'BIT'
const OPS: Op[] = ['AND', 'ORA', 'EOR', 'BIT']

const WHAT: Record<Op, string> = {
  AND: 'A result bit is 1 only where both bits are 1. The 0s of the mask clear bits.',
  ORA: 'A result bit is 1 where either bit is 1. The 1s of the mask set bits.',
  EOR: 'A result bit is 1 where the two bits differ. The 1s of the mask flip bits.',
  BIT: 'A doesn’t change. N and V copy bits 7 and 6 of the byte, and Z = 1 if A AND the byte is 0.',
}

/** One byte as eight clickable bits. */
function BitRow({ value, onFlip, label }: { value: number; onFlip?: (b: number) => void; label: string }) {
  return (
    <div className="bp-row lp-row">
      <span className="lp-label">{label}</span>
      <div className="bp-bits">
        {Array.from({ length: 8 }, (_, i) => 7 - i).map((b) =>
          onFlip ? (
            <button
              key={b}
              className={`bp-bit${bit(value, b) ? ' is-one' : ''}`}
              onClick={() => onFlip(b)}
              title={`Bit ${b}: click to flip`}
            >
              <small>{b}</small>
              {bit(value, b)}
            </button>
          ) : (
            <span key={b} className={`bp-bit lp-result${bit(value, b) ? ' is-one' : ''}`}>
              <small>{b}</small>
              {bit(value, b)}
            </span>
          ),
        )}
      </div>
      <span className="bp-value">
        {hex2(value)} <span className="muted">{bin8(value)}</span>
      </span>
    </div>
  )
}

/** Set A and a mask bit by bit, and see what AND, ORA, EOR and BIT make of them. */
export function LogicPlayground() {
  const [a, setA] = useState(0b10110110)
  const [mask, setMask] = useState(0b00001111)
  const [op, setOp] = useState<Op>('AND')
  const result = op === 'BIT' ? a : logic(op, a, mask)
  const flags = op === 'BIT' ? bitTest(a, mask) : { n: bit(result, 7), z: result === 0 ? 1 : 0, v: undefined }
  const operand = op === 'BIT' ? 'byte' : 'mask'

  return (
    <div className="bit-playground">
      <div className="bp-ops lp-ops">
        <div className="segmented" role="group" aria-label="Instruction">
          {OPS.map((o) => (
            <button key={o} className={o === op ? 'is-active' : undefined} onClick={() => setOp(o)}>
              {o}
            </button>
          ))}
        </div>
      </div>
      <BitRow label="A" value={a} onFlip={(b) => setA(a ^ (1 << b))} />
      <BitRow label={operand} value={mask} onFlip={(b) => setMask(mask ^ (1 << b))} />
      <BitRow label={op === 'BIT' ? 'A after' : 'result'} value={result} />
      <div className="bp-flags lp-flags">
        <span className={flags.n ? 'on' : ''}>N {flags.n}</span>
        {flags.v !== undefined && <span className={flags.v ? 'on' : ''}>V {flags.v}</span>}
        <span className={flags.z ? 'on' : ''}>Z {flags.z}</span>
      </div>
      <p className="muted lp-what">{WHAT[op]}</p>
      <div className="bp-ops">
        <button onClick={() => setA(result)} disabled={op === 'BIT' || result === a}>
          A = result
        </button>
        <button className="link" onClick={() => setMask(mask ^ 0xff)}>
          invert the {operand}
        </button>
      </div>
    </div>
  )
}
