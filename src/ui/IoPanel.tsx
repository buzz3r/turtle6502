import { useEffect, useRef } from 'react'
import type { Machine } from '../machine/machine'
import { IO_BASE, REGISTERS } from '../machine/turtle'

const hex = (v: number, digits = 2) => '$' + v.toString(16).toUpperCase().padStart(digits, '0')

/** The Turtle Chip's registers. Rows light up when the program writes to them. */
export function IoPanel({ machine }: { machine: Machine }) {
  const seen = useRef(new Uint32Array(256))
  const t = machine.turtle

  const rows = REGISTERS.map((r) => {
    const written = t.writes[r.offset] !== seen.current[r.offset]
    return { ...r, written, value: machine.peek(IO_BASE + r.offset) }
  })
  // Remember what was shown, after rendering (render itself must stay pure).
  useEffect(() => {
    seen.current.set(t.writes)
  })

  return (
    <section className="panel">
      <h3>
        Turtle Chip <span className="muted">$D000</span>
      </h3>
      <table className="io">
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className={r.written ? 'written' : undefined} title={`write: ${r.write}\nread: ${r.read}`}>
              <td className="io-name">{r.name}</td>
              <td className="muted">{hex(IO_BASE + r.offset, 4)}</td>
              <td className="v-hex">{r.write !== '–' && r.read === '–' ? '' : hex(r.value)}</td>
              <td className="io-help">{r.read === '–' ? r.write : r.write === '–' ? r.read : r.write}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
