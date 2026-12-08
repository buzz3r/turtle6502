import { AddressFlow, RecordStrip, ZeroPageRing } from './AddressGraphics'
import { CodeBlock } from './CodeBlock'
import { AddressExplorer } from './Explorers'

export function Indexed() {
  return (
    <>
      <p className="lead">
        An absolute address names one byte. Programs that work on tables, lists or text need to reach many bytes with
        the same instruction. Indexed addressing does that: the CPU adds X or Y to the address in the instruction, so
        the same instruction reaches a different byte every time the index changes.
      </p>

      <h2>Absolute, indexed: a window of 256 bytes</h2>
      <p>
        In <code>LDA table,X</code>, the operand is a <em>base address</em>. While the instruction runs, the CPU adds X
        to it and uses the sum, the <em>effective address</em>:
      </p>
      <AddressFlow mode="abx" operand={0x1230} x={0x05} mem={{ 0x1235: 0x2a }} />
      <p>
        Since X and Y go from 0 to 255, one indexed instruction can reach 256 bytes, starting at its base address.
        The index is always added, never subtracted, so the effective address is never below the base. (The one
        exception: a base near $FFFF plus a large index wraps around to the start of memory.)
      </p>
      <p>
        When the sum crosses into the next page, for example $12F0 + $20 = $1310, a read takes one extra cycle. In
        tight loops, that's a reason to keep tables from straddling a page boundary.
      </p>
      <p>Indexing is for data: loads, stores, arithmetic and comparisons. Branches and jumps can't be indexed.</p>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Instructions</th>
            <th>Absolute,X</th>
            <th>Absolute,Y</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>LDA STA ADC SBC AND ORA EOR CMP</code>
            </td>
            <td>yes</td>
            <td>yes</td>
          </tr>
          <tr>
            <td>
              <code>ASL LSR ROL ROR INC DEC</code>
            </td>
            <td>yes</td>
            <td>no</td>
          </tr>
          <tr>
            <td>
              <code>LDY</code> / <code>LDX</code>
            </td>
            <td>
              <code>LDY</code> only
            </td>
            <td>
              <code>LDX</code> only
            </td>
          </tr>
          <tr>
            <td>
              <code>STX STY CPX CPY BIT</code>
            </td>
            <td>no</td>
            <td>no</td>
          </tr>
        </tbody>
      </table>

      <h2>Tables and records</h2>
      <p>
        A table of single bytes is the simplest case: <code>LDA lengths,X</code> with X counting up from 0 reads one
        entry after the other. Often each entry has several fields, though: a <em>record</em>. Then X points at the
        start of a record, and each field sits at a fixed distance from it. The assembler adds that distance to the
        base address, so <code>shapes+2,X</code> is still a single instruction:
      </p>
      <RecordStrip
        name="shapes"
        fields={['sides', 'turn', 'length', 'x', 'y']}
        records={[
          [4, 64, 40, 20, 150],
          [3, 85, 50, 95, 150],
        ]}
      />
      <p>Moving to the next record means adding the record size to X:</p>
      <CodeBlock>{`
    lda shapes+2,x  ; this record's length
    sta FORWARD
    txa             ; X = X + 5: on to the next record
    clc
    adc #5
    tax
`}</CodeBlock>
      <p>
        Indexing comfortably handles buffers, lookup tables and short messages. It can't reach beyond 256 bytes from
        its base, though. For larger data, such as a whole picture or a long text, you'll need indirect addressing.
      </p>

      <h2>Zero page, indexed: it wraps around</h2>
      <p>
        <code>LDA $40,X</code> with a zero page base looks like the absolute version, and it's shorter and faster, just
        like plain zero page addressing. There's one difference: the result always stays in zero page. If the sum is
        larger than $FF, the carry is dropped, so the address wraps around to the start of zero page:
      </p>
      <ZeroPageRing base={0xf0} x={0x20} />
      <p>
        Since every zero page address can reach every other one, this mode can even index “backwards”. An index of $FF
        works like −1, $FE like −2, and so on: <code>LDA $80,X</code> with X = $FF reads $7F.
      </p>
      <p>
        Most instructions only index zero page with X. The exceptions are <code>LDX</code> and <code>STX</code>, which
        use Y instead, since they can't very well index with X itself: <code>LDX $40,Y</code>.
      </p>

      <h2>Try it</h2>
      <p>Change the base address and the index registers, and watch where the CPU ends up. Try crossing a page, and making zero page wrap.</p>
      <AddressExplorer modes={['abx', 'aby', 'zpx']} />

      <h2>Summary</h2>
      <ul>
        <li>Indexed addressing adds X or Y to the base address in the instruction.</li>
        <li>
          Absolute indexing reaches 256 bytes upwards from its base, and costs a cycle more when it crosses a page.
        </li>
        <li>
          Records use the same index with different bases: <code>table+1,X</code>, <code>table+2,X</code> … Step X by
          the record size.
        </li>
        <li>Zero page indexing stays inside zero page, wrapping around; large indexes act like negative ones.</li>
        <li>For data larger than 256 bytes, indexing isn't enough: use indirect addressing.</li>
      </ul>
    </>
  )
}
