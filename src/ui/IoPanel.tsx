import { useEffect, useRef } from 'react'
import { FLAG } from '../emu/cpu'
import type { Chip, RegisterInfo } from '../machine/chip'
import type { Machine } from '../machine/machine'
import { PIXEL_IRQ, PIXEL_REGISTERS, type PixelChip } from '../machine/pixel'
import { IRQ, REGISTERS } from '../machine/turtle'

const hex = (v: number, digits = 2) => '$' + v.toString(16).toUpperCase().padStart(digits, '0')

/** The Turtle Chip's registers and interrupt events. */
export function IoPanel({ machine }: { machine: Machine }) {
  return (
    <>
      <RegisterTable machine={machine} registers={REGISTERS} />
      <InterruptStatus machine={machine} events={TURTLE_EVENTS} />
    </>
  )
}

/** The Pixel Chip's registers, the keys held and its interrupt events. */
export function PixelPanel({ machine }: { machine: Machine<PixelChip> }) {
  const keys = machine.chip.keys
  return (
    <>
      <RegisterTable machine={machine} registers={PIXEL_REGISTERS} />
      <div className="keypad" title="Keys held (KEYS_LO / KEYS_HI)">
        {KEYPAD.map((k) => (
          <span key={k} className={`keypad-key${keys & (1 << k) ? ' on' : ''}`}>
            {k.toString(16).toUpperCase()}
          </span>
        ))}
      </div>
      <InterruptStatus machine={machine} events={PIXEL_EVENTS} />
    </>
  )
}

/** The keypad as it is laid out on the keyboard (1234 / QWER / ASDF / ZXCV). */
const KEYPAD = [0x1, 0x2, 0x3, 0xc, 0x4, 0x5, 0x6, 0xd, 0x7, 0x8, 0x9, 0xe, 0xa, 0x0, 0xb, 0xf]

/** A chip's registers. Rows light up when the program writes to them. */
function RegisterTable({ machine, registers }: { machine: Machine<Chip>; registers: RegisterInfo[] }) {
  const seen = useRef(new Uint32Array(256))
  const chip = machine.chip
  const base = machine.def.ioBase

  const rows = registers.map((r) => {
    const written = chip.writes[r.offset] !== seen.current[r.offset]
    return { ...r, written, value: machine.peek(base + r.offset) }
  })
  // Remember what was shown, after rendering (render itself must stay pure).
  useEffect(() => {
    seen.current.set(chip.writes)
  })

  return (
    <table className="io">
      <tbody>
        {rows.map((r) => (
          <tr key={r.name} className={r.written ? 'written' : undefined} title={`write: ${r.write}\nread: ${r.read}`}>
            <td className="io-name">{r.name}</td>
            <td className="muted">{hex(base + r.offset, 4)}</td>
            <td className="v-hex">{r.write !== '–' && r.read === '–' ? '' : hex(r.value)}</td>
            <td className="io-help">{r.read === '–' ? r.write : r.write === '–' ? r.read : r.write}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

interface IrqEvent {
  name: string
  label: string
  bit: number
}

const TURTLE_EVENTS: IrqEvent[] = [
  { name: 'IRQ_FRAME', label: 'FRAME', bit: IRQ.IRQ_FRAME },
  { name: 'IRQ_KEY', label: 'KEY', bit: IRQ.IRQ_KEY },
  { name: 'IRQ_EDGE', label: 'EDGE', bit: IRQ.IRQ_EDGE },
  { name: 'IRQ_TIMER', label: 'TIMER', bit: IRQ.IRQ_TIMER },
]

const PIXEL_EVENTS: IrqEvent[] = [
  { name: 'IRQ_FRAME', label: 'FRAME', bit: PIXEL_IRQ.IRQ_FRAME },
  { name: 'IRQ_KEY', label: 'KEY', bit: PIXEL_IRQ.IRQ_KEY },
  { name: 'IRQ_TIMER', label: 'TIMER', bit: PIXEL_IRQ.IRQ_TIMER },
]

/** A chip with interrupt events: IRQ_ENABLE and IRQ_FLAGS. */
type IrqChip = Chip & { irqFlags: number; irqEnable: number }

/** The interrupt events (lit = flagged, dim = not enabled) and the state of the IRQ line. */
function InterruptStatus({ machine, events }: { machine: Machine<IrqChip>; events: IrqEvent[] }) {
  const t = machine.chip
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
        {events.map((e) => {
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
