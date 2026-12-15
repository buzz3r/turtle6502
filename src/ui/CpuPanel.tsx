import { FLAG } from '../emu/cpu'
import { disassemble } from '../emu/opcodes'
import type { Chip } from '../machine/chip'
import type { Machine } from '../machine/machine'

const hex = (v: number, digits = 2) => '$' + v.toString(16).toUpperCase().padStart(digits, '0')
const bin = (v: number) => {
  const s = v.toString(2).padStart(8, '0')
  return `%${s.slice(0, 4)} ${s.slice(4)}`
}

const FLAGS: [keyof typeof FLAG, string, string][] = [
  ['N', 'Negative', 'A copy of bit 7 of the last result. It is 1 when the result is negative as a signed number.'],
  ['V', 'Overflow', 'Set when ADC or SBC gives a signed result outside −128…127. BIT copies bit 6 into it.'],
  ['U', 'Unused', 'Has no function. It always reads as 1.'],
  ['B', 'Break', 'Exists only in the copy pushed to the stack: 1 for BRK and PHP, 0 for an interrupt.'],
  ['D', 'Decimal', 'When set, ADC and SBC calculate in binary-coded decimal. SED sets it, CLD clears it.'],
  ['I', 'Interrupt disable', 'When set, the CPU ignores IRQ interrupts (NMI still gets through). SEI sets it, CLI clears it.'],
  ['Z', 'Zero', 'Set when the last result was 0. After CMP it means the two values were equal.'],
  ['C', 'Carry', 'The bit carried out by ADC and by shifts. After SBC or CMP it is 1 when there was no borrow.'],
]

export function CpuPanel({ machine }: { machine: Machine<Chip> }) {
  const { cpu } = machine
  const next = disassemble((a) => machine.peek(a), cpu.pc)

  return (
    <>
      <table className="regs">
        <tbody>
          {(['a', 'x', 'y'] as const).map((r) => (
            <tr key={r}>
              <th>{r.toUpperCase()}</th>
              <td className="v-hex">{hex(cpu[r])}</td>
              <td className="v-dec">{cpu[r]}</td>
              <td className="v-bin">{bin(cpu[r])}</td>
            </tr>
          ))}
          <tr>
            <th>SP</th>
            <td className="v-hex">{hex(cpu.sp)}</td>
            <th>PC</th>
            <td className="v-hex">{hex(cpu.pc, 4)}</td>
          </tr>
        </tbody>
      </table>

      <div className="flags">
        {FLAGS.map(([name, title, help]) => (
          <div
            key={name}
            className={`flag${cpu.flag(FLAG[name]) ? ' on' : ''}`}
            tabIndex={0}
            aria-describedby={`flag-tip-${name}`}
          >
            <span className="led" />
            {name}
            <span
              className="tip-box flag-tip"
              role="tooltip"
              id={`flag-tip-${name}`}
            >
              <span className="tip-head">
                <b>{name}</b> {title}
              </span>
              <span className="tip-does">{help}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="next">
        <span className="muted">next</span> <code>{machine.halted ? '—' : next.text}</code>
      </div>
      <div className="counters">
        <span>
          <b>{cpu.cycles.toLocaleString('en')}</b> cycles
        </span>
        <span>
          <b>{machine.instructions.toLocaleString('en')}</b> instructions
        </span>
      </div>
    </>
  )
}
