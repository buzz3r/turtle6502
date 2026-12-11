import { useEffect, useRef } from 'react'
import { FLAG } from '../emu/cpu'
import type { Machine } from '../machine/machine'
import { IO_BASE, IRQ, REGISTERS } from '../machine/turtle'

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
    <>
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
      <InterruptStatus machine={machine} />
    </>
  )
}

const EVENTS = [
  { name: 'IRQ_FRAME', label: 'FRAME', bit: IRQ.IRQ_FRAME },
  { name: 'IRQ_KEY', label: 'KEY', bit: IRQ.IRQ_KEY },
  { name: 'IRQ_EDGE', label: 'EDGE', bit: IRQ.IRQ_EDGE },
  { name: 'IRQ_TIMER', label: 'TIMER', bit: IRQ.IRQ_TIMER },
]

/** The interrupt events (lit = flagged, dim = not enabled) and the state of the IRQ line. */
function InterruptStatus({ machine }: { machine: Machine }) {
  const t = machine.turtle
  const masked = machine.cpu.flag(FLAG.I)
  let line: string
  let lineClass = ''
  if (machine.inHandler) {
    line = `running the ${machine.inHandler} handler`
    lineClass = 'is-running'
  } else if (t.irqLine) {
    line = masked ? 'waiting: interrupts are off (I flag set)' : 'active'
    lineClass = masked ? 'is-waiting' : 'is-running'
  } else {
    line = t.irqEnable ? 'quiet' : 'quiet: no events enabled'
  }

  return (
    <div className="irq-status">
      <div className="irq-events">
        {EVENTS.map((e) => {
          const flagged = (t.irqFlags & e.bit) !== 0
          const enabled = (t.irqEnable & e.bit) !== 0
          return (
            <div
              key={e.name}
              className={`flag irq-event${flagged ? ' on' : ''}${enabled ? ' is-enabled' : ''}`}
              title={`${e.name} (${hex(e.bit)}): ${flagged ? 'flagged' : 'not flagged'}, ${enabled ? 'enabled' : 'not enabled'}`}
            >
              <span className="led" />
              {e.label}
            </div>
          )
        })}
      </div>
      <div className={`irq-line ${lineClass}`}>
        <span className="muted">IRQ line:</span> {line}
      </div>
    </div>
  )
}
