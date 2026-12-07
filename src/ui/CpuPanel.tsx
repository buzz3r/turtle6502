import { FLAG } from '../emu/cpu'
import { disassemble } from '../emu/opcodes'
import type { Machine } from '../machine/machine'

const hex = (v: number, digits = 2) => '$' + v.toString(16).toUpperCase().padStart(digits, '0')
const bin = (v: number) => {
  const s = v.toString(2).padStart(8, '0')
  return `%${s.slice(0, 4)} ${s.slice(4)}`
}

const FLAGS: [keyof typeof FLAG, string][] = [
  ['N', 'Negative: bit 7 of the last result'],
  ['V', 'oVerflow: signed result out of range'],
  ['U', 'unused, always 1'],
  ['B', 'Break (only on the stack)'],
  ['D', 'Decimal mode for ADC/SBC'],
  ['I', 'Interrupt disable'],
  ['Z', 'Zero: the last result was 0'],
  ['C', 'Carry: from ADC, SBC, CMP, shifts'],
]

export function CpuPanel({ machine }: { machine: Machine }) {
  const { cpu } = machine
  const next = disassemble((a) => machine.peek(a), cpu.pc)

  return (
    <section className="panel">
      <h3>CPU</h3>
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
        {FLAGS.map(([name, help]) => (
          <div key={name} className={`flag${cpu.flag(FLAG[name]) ? ' on' : ''}`} title={help}>
            <span className="led" />
            {name}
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
    </section>
  )
}
