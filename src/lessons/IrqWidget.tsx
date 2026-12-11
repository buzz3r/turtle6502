import { useState } from 'react'
import { IRQ } from '../machine/turtle'
import { hex2 } from './bits'

const EVENTS = [
  { name: 'IRQ_TIMER', bit: IRQ.IRQ_TIMER },
  { name: 'IRQ_EDGE', bit: IRQ.IRQ_EDGE },
  { name: 'IRQ_KEY', bit: IRQ.IRQ_KEY },
  { name: 'IRQ_FRAME', bit: IRQ.IRQ_FRAME },
]

const bin4 = (v: number) => v.toString(2).padStart(4, '0')

/**
 * The Turtle Chip's interrupt registers to play with: raise events, enable
 * them, acknowledge them, and see when the IRQ line is active.
 */
export function IrqWidget() {
  const [enable, setEnable] = useState(IRQ.IRQ_FRAME)
  const [flags, setFlags] = useState(0)
  const [iFlag, setIFlag] = useState(false)

  const line = (flags & enable) !== 0
  const read = flags | (line ? 0x80 : 0)
  const taken = line && !iFlag

  return (
    <div className="irq-widget">
      <table>
        <thead>
          <tr>
            <th />
            {EVENTS.map((e) => (
              <th key={e.name}>
                {e.name}
                <small>bit {Math.log2(e.bit)}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>happened</td>
            {EVENTS.map((e) => (
              <td key={e.name}>
                <button
                  className={`irq-dot${flags & e.bit ? ' is-on' : ''}`}
                  onClick={() => setFlags((f) => f | e.bit)}
                  title={`Make ${e.name} happen: the chip sets its flag`}
                  aria-label={`raise ${e.name}`}
                />
              </td>
            ))}
          </tr>
          <tr>
            <td>enabled</td>
            {EVENTS.map((e) => (
              <td key={e.name}>
                <input
                  type="checkbox"
                  checked={(enable & e.bit) !== 0}
                  onChange={() => setEnable((v) => v ^ e.bit)}
                  aria-label={`enable ${e.name}`}
                />
              </td>
            ))}
          </tr>
          <tr>
            <td>acknowledge</td>
            {EVENTS.map((e) => (
              <td key={e.name}>
                <button className="link" disabled={!(flags & e.bit)} onClick={() => setFlags((f) => f & ~e.bit)}>
                  write {hex2(e.bit)}
                </button>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <div className="irq-widget-out">
        <div>
          <code>IRQ_ENABLE</code> = {hex2(enable)} <span className="muted">(%{bin4(enable)})</span>
        </div>
        <div>
          <code>IRQ_FLAGS</code> reads {hex2(read)}{' '}
          <span className="muted">
            (%{line ? '1' : '0'}000{bin4(flags)}, bit 7 {line ? 'set' : 'clear'})
          </span>
        </div>
        <label>
          <input type="checkbox" checked={iFlag} onChange={() => setIFlag((v) => !v)} /> I flag set (<code>SEI</code>)
        </label>
        <div className={`irq-widget-line${taken ? ' is-taken' : line ? ' is-waiting' : ''}`}>
          {taken
            ? 'IRQ line active: the CPU jumps to the handler.'
            : line
              ? 'IRQ line active, but the I flag holds it back until CLI.'
              : 'IRQ line quiet: no enabled event is flagged.'}
        </div>
      </div>
    </div>
  )
}
