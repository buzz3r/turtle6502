import { ByteBoxes, PageMap } from './AddressGraphics'
import { CodeBlock } from './CodeBlock'
import { EncodingExplorer } from './Explorers'

export function AddressModes() {
  return (
    <>
      <p className="lead">
        Most instructions work on some piece of data: a register, a number, a byte somewhere in memory. The{' '}
        <em>address mode</em> says where that data comes from. It's encoded in the opcode, so <code>LDA</code> is not
        one instruction but eight, one for each way of finding the byte to load.
      </p>

      <h2>Opcode and operand</h2>
      <p>
        An instruction is one, two or three bytes. The first byte is the <em>opcode</em>: it tells the CPU both what to
        do and which address mode to use. The bytes after it, if any, are the <em>operand</em>: a value, an address or
        an offset.
      </p>
      <ByteBoxes asm="inx" bytes={[{ value: 0xe8, label: 'opcode', op: true }]} note="implied" />
      <ByteBoxes
        asm="lda #$34"
        bytes={[
          { value: 0xa9, label: 'opcode', op: true },
          { value: 0x34, label: 'value' },
        ]}
        note="immediate"
      />
      <ByteBoxes
        asm="lda $34"
        bytes={[
          { value: 0xa5, label: 'opcode', op: true },
          { value: 0x34, label: 'address' },
        ]}
        note="zero page"
      />
      <ByteBoxes
        asm="lda $1234"
        bytes={[
          { value: 0xad, label: 'opcode', op: true },
          { value: 0x34, label: 'low byte' },
          { value: 0x12, label: 'high byte' },
        ]}
        note="absolute"
      />
      <p>
        Note that a two-byte address is stored “backwards”, low byte first. That's the 6502's convention everywhere,
        and the assembler handles it for you.
      </p>

      <h2>No address at all: implied and accumulator</h2>
      <p>
        Some instructions need no operand, because the opcode already says everything. <code>INX</code> can only mean
        the X register, <code>CLC</code> can only mean the carry flag. This is called <em>implied</em> addressing, and
        such instructions take a single byte.
      </p>
      <p>
        Two implied instructions are handy while you're developing a program. <code>NOP</code> (no operation) does
        nothing at all. Overwriting an instruction's bytes with <code>NOP</code>s removes it without moving the rest of
        the program, and a few <code>NOP</code>s can reserve room for code you'll add later. <code>BRK</code> stops the
        program. Put one after a part you want to check, look at the registers and memory, then remove it. In this
        playground, <code>BRK</code> simply halts the machine.
      </p>
      <p>
        The shift and rotate instructions can work on memory or on the accumulator. When they work on A, you write{' '}
        <code>A</code> as the operand, as in <code>ASL A</code>. This <em>accumulator</em> mode works just like
        implied: one byte, no address.
      </p>
      <p>
        Related: <code>INC</code> and <code>DEC</code> add or subtract 1 directly in memory, the way <code>INX</code>{' '}
        and <code>DEX</code> do for X. They need an address, and they set the Z and N flags from the new value.
      </p>
      <CodeBlock>{`
    inc count       ; count = count + 1, without touching A
    dec lives       ; lives = lives - 1; Z is set when it reaches 0
`}</CodeBlock>

      <h2>A value, not an address: immediate</h2>
      <p>
        With <code>#</code>, the operand is the value itself: <code>LDA #$34</code> loads the number $34. It's two
        bytes long and fast, which makes it the mode you'll use most for constants.
      </p>
      <p>
        Only instructions that <em>read</em> a value can use it. <code>STA #5</code> makes no sense: a store needs a
        place in memory to put A.
      </p>
      <p>
        The <code>#</code> is easy to forget, and both versions often assemble. <code>LDA $34</code> without the{' '}
        <code>#</code> loads whatever is in memory at address $34, which can be anything.
      </p>
      <p>
        Immediate values are also easy to overuse. Suppose a program draws its whole picture with steps of 20 pixels,
        and <code>#20</code> appears in thirty places. Making the picture bigger means finding and changing all of
        them, and hoping that none of the 20s meant something else. Give such numbers a name instead. A constant like{' '}
        <code>STEP = 20</code> keeps one place to change at assembly time. If the value should change while the
        program runs, keep it in memory, as a variable, and load it from there.
      </p>
      <CodeBlock>{`
STEP = 20           ; a named constant: change it here only

    lda #STEP       ; still immediate: the value is copied into the code
    sta FORWARD
    lda step        ; a variable in memory: can change at run time
    sta FORWARD
`}</CodeBlock>

      <h2>One address anywhere: absolute</h2>
      <p>
        An <em>absolute</em> operand is a full 16-bit address, $0000 to $FFFF, so the instruction can reach any byte in
        memory. It takes three bytes: opcode, low byte, high byte. The Turtle Chip registers are used like this:{' '}
        <code>STA FORWARD</code> stores A at the absolute address $D000.
      </p>
      <p>
        <code>JMP</code> and <code>JSR</code> use absolute addresses too, which is why they can jump anywhere. The
        limit is that an absolute operand always names exactly one address. To work through a range of bytes, you'll
        need indexing, the topic of the next lesson.
      </p>

      <h2>Pages, and the zero page</h2>
      <p>
        The high byte of an address is called its <em>page</em>. $1234 is byte $34 of page $12. With 256 pages of 256
        bytes each, the whole address space fits in a 16 × 16 grid:
      </p>
      <PageMap />
      <p>
        Page zero, $0000 to $00FF, is special. Its addresses have a high byte of 0, so the 6502 has a{' '}
        <em>zero page</em> mode that stores only the low byte. Instructions using it are one byte shorter and one cycle
        faster:
      </p>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Instruction</th>
            <th>Mode</th>
            <th>Bytes</th>
            <th>Cycles</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>lda $1234</code>
            </td>
            <td>absolute</td>
            <td>3</td>
            <td>4</td>
          </tr>
          <tr>
            <td>
              <code>lda $34</code>
            </td>
            <td>zero page</td>
            <td>2</td>
            <td>3</td>
          </tr>
          <tr>
            <td>
              <code>inc $1234</code>
            </td>
            <td>absolute</td>
            <td>3</td>
            <td>6</td>
          </tr>
          <tr>
            <td>
              <code>inc $34</code>
            </td>
            <td>zero page</td>
            <td>2</td>
            <td>5</td>
          </tr>
        </tbody>
      </table>
      <p>
        ca65 picks zero page mode by itself whenever it knows the address is below $100, even if you write it as{' '}
        <code>$0034</code>. So it's enough to give your variables zero page addresses, like <code>count = $30</code>. Define them before you use them, so the
        assembler knows their size in time.
      </p>
      <p>
        That makes zero page the best place for variables you use often. It's also needed for pointers, as you'll see
        in the lesson on indirect addressing. On real computers, the operating system claims most of zero page, and
        finding a few free bytes can be a hunt. In this playground, all 256 bytes are yours.
      </p>

      <h2>Try it</h2>
      <p>
        Type an instruction to see its bytes, its address mode and how many cycles it takes. Try the same mnemonic with
        different operands.
      </p>
      <EncodingExplorer />

      <h2>Summary</h2>
      <ul>
        <li>The opcode encodes the operation and the address mode; the operand bytes follow, low byte first.</li>
        <li>
          Implied (<code>INX</code>) and accumulator (<code>ASL A</code>) instructions have no address and take one
          byte.
        </li>
        <li>
          Immediate (<code>#</code>) operands are values. Give repeated values a name, or keep them in memory if they
          can change.
        </li>
        <li>Absolute operands reach any single address. Zero page operands reach $00–$FF, shorter and faster.</li>
        <li>
          <code>INC</code> and <code>DEC</code> change memory directly.
        </li>
      </ul>
    </>
  )
}
