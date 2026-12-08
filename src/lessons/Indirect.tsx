import { AddressFlow } from './AddressGraphics'
import { CodeBlock } from './CodeBlock'
import { AddressExplorer } from './Explorers'

export function Indirect() {
  return (
    <>
      <p className="lead">
        So far, every address has been written into the program itself. Indirect addressing adds one step: the
        instruction names a place in memory that holds an address, a <em>pointer</em>, and the CPU follows it. Change
        the pointer, and the same instruction works somewhere else entirely.
      </p>

      <h2>Indirect jumps</h2>
      <p>
        <code>JMP</code> is the only instruction with a plain indirect mode, written with parentheses. The CPU reads
        two bytes at the given address, low byte first, and jumps to the address they hold:
      </p>
      <AddressFlow mode="ind" operand={0x0314} mem={{ 0x0314: 0x31, 0x0315: 0xea }} />
      <p>
        Why not just jump to $EA31 directly? Because the pointer can change. A two-byte variable that holds the
        address of a routine is called a <em>vector</em>. Code that jumps through a vector doesn't decide where it
        goes. Whoever last wrote the vector does.
      </p>
      <p>
        Computer makers use this to keep their built-in software flexible. The operating system sits in ROM and can
        never be changed. But at important points, such as handling an interrupt, it jumps through vectors kept in RAM.
        A program can point such a vector at its own routine and so change how the system behaves, without touching
        the ROM.
      </p>
      <p>
        One quirk to know about: the original 6502 doesn't carry into the high byte when it reads the pointer. A
        pointer at $12FF is read from $12FF and $1200, not $1300. Keep vectors away from the last byte of a page.
      </p>

      <h2>Indirect, indexed: data anywhere</h2>
      <p>
        Indexed addressing reaches only 256 bytes from a fixed base. <em>Indirect, indexed</em> addressing removes that
        limit. In <code>LDA (ptr),Y</code>, <code>ptr</code> is a zero page address holding a pointer. The CPU reads
        the pointer, adds Y to it and uses the result:
      </p>
      <AddressFlow mode="izy" operand={0xc0} y={0x03} mem={{ 0xc0: 0x11, 0xc1: 0x22, 0x2214: 0x41 }} />
      <p>Two rules come with it. The pointer must be in zero page, and the index is always Y.</p>
      <p>
        If you can point anywhere, why add Y at all? Because data comes in pieces: one line of a picture, one name in a
        list, one shape. The pointer marks the start of the current piece, and Y walks through it. Think of reading a
        long book: your bookmark (the pointer) stays at the start of the page, and your finger (Y) moves along the
        lines. When you're done with a page, you move the bookmark on, by adding the page size to the pointer, and
        start again with Y at 0.
      </p>
      <CodeBlock>{`
ptr = $20           ; two bytes: $20 low, $21 high

    lda #<shape     ; point at the data
    sta ptr
    lda #>shape
    sta ptr+1

    ldy #0
    lda (ptr),y     ; first byte of the shape
    iny
    lda (ptr),y     ; second byte

    clc             ; move the pointer on by 40 bytes (16-bit add)
    lda ptr
    adc #40
    sta ptr
    lda ptr+1
    adc #0
    sta ptr+1
`}</CodeBlock>
      <p>
        That's the most important use of indirect addressing: one routine that works on whatever data the pointer
        points to. Every bigger 6502 program uses it.
      </p>

      <h2>Indexed, indirect: picking a pointer</h2>
      <p>
        There's a second combination that's rarely used. In <code>LDA (ptrs,X)</code>, X is added <em>first</em>, to
        pick one pointer out of a table of pointers in zero page. Then the CPU follows that pointer, with no index
        added at the end:
      </p>
      <AddressFlow mode="izx" operand={0xc0} x={0x04} mem={{ 0xc4: 0x00, 0xc5: 0x30, 0x3000: 0x07 }} />
      <p>
        Each pointer takes two bytes, so X steps in twos: 0, 2, 4 … This suits a program that juggles several data
        streams at once, such as one buffer per input line, with X choosing the stream. <code>INC ptrs,X</code> then
        moves that stream's pointer on. Most programmers can do without it.
      </p>

      <h2>Room for pointers</h2>
      <p>
        Every pointer used by <code>(ptr),Y</code> or <code>(ptrs,X)</code> needs two bytes in zero page. On real
        machines, the operating system uses most of zero page for itself, and the few free bytes are valuable: find the
        ones marked as free or as scratch space in your machine's memory map, and save them for pointers. In this
        playground, you can use any zero page byte.
      </p>

      <h2>Try it</h2>
      <p>
        Pick a mode, then change the pointer bytes and the index. Notice how small changes to the pointer move the
        result far, while Y only fine-tunes it.
      </p>
      <AddressExplorer modes={['ind', 'izy', 'izx']} />

      <h2>Summary</h2>
      <ul>
        <li>
          A pointer is an address stored in memory, low byte first. <code>#&lt;label</code> and{' '}
          <code>#&gt;label</code> give you its two bytes.
        </li>
        <li>
          <code>JMP (vector)</code> jumps to the address in the vector, so where it goes can change at run time.
        </li>
        <li>
          <code>LDA (ptr),Y</code> reads from the pointer plus Y. The pointer must be in zero page. This is how you
          reach data anywhere in memory.
        </li>
        <li>
          <code>LDA (ptrs,X)</code> picks a pointer from a table in zero page with X. Rarely needed.
        </li>
      </ul>
    </>
  )
}
