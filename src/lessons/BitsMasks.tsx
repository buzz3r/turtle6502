import { CodeBlock } from './CodeBlock'
import { lessonUrl } from './lessons'
import { LogicPlayground } from './LogicPlayground'

/** One row of a truth table. */
const Row = ({ a, b, and, or, eor }: { a: number; b: number; and: number; or: number; eor: number }) => (
  <tr>
    <td>{a}</td>
    <td>{b}</td>
    <td>{and}</td>
    <td>{or}</td>
    <td>{eor}</td>
  </tr>
)

export function BitsMasks() {
  return (
    <>
      <p className="lead">
        A byte isn't always a number. Often each of its eight bits means something on its own: a key that is held, an
        event that happened, a pixel that is lit. Four instructions work on bits like that: <code>AND</code>,{' '}
        <code>ORA</code> and <code>EOR</code> change chosen bits of A, and <code>BIT</code> tests them.
      </p>

      <h2>One column at a time</h2>
      <p>
        <code>AND</code>, <code>ORA</code> and <code>EOR</code> combine A with a second byte, the <em>mask</em>. There's
        no carry and no column affects another. Bit 0 of the result only depends on bit 0 of A and bit 0 of the mask,
        bit 1 on the two bit 1s, and so on. For each column, the rule is:
      </p>
      <table className="calc-table">
        <thead>
          <tr>
            <th>A bit</th>
            <th>mask bit</th>
            <th>
              <code>AND</code>
            </th>
            <th>
              <code>ORA</code>
            </th>
            <th>
              <code>EOR</code>
            </th>
          </tr>
        </thead>
        <tbody>
          <Row a={0} b={0} and={0} or={0} eor={0} />
          <Row a={0} b={1} and={0} or={1} eor={1} />
          <Row a={1} b={0} and={0} or={1} eor={1} />
          <Row a={1} b={1} and={1} or={1} eor={0} />
        </tbody>
      </table>
      <ul>
        <li>
          <code>AND</code> (“and”) gives 1 only if both bits are 1.
        </li>
        <li>
          <code>ORA</code> (“or with A”) gives 1 if either bit is 1, or both.
        </li>
        <li>
          <code>EOR</code> (“exclusive or”) gives 1 if the two bits are different.
        </li>
      </ul>
      <p>
        The result goes back into A, and N and Z are set from it like after a load. The mask can be a value (
        <code>and #%00001111</code>) or a byte in memory (<code>and mask</code>, <code>and table,x</code>), with all
        the address modes of <code>LDA</code>.
      </p>
      <p>
        It's easier to think of the mask as a stencil than to remember the table. Look at what each instruction does
        where the mask has a 1, and where it has a 0:
      </p>
      <table className="calc-table">
        <thead>
          <tr>
            <th />
            <th>where the mask is 1</th>
            <th>where the mask is 0</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>AND</code>
            </td>
            <td>the bit of A stays</td>
            <td>the bit becomes 0: cleared</td>
          </tr>
          <tr>
            <td>
              <code>ORA</code>
            </td>
            <td>the bit becomes 1: set</td>
            <td>the bit of A stays</td>
          </tr>
          <tr>
            <td>
              <code>EOR</code>
            </td>
            <td>the bit flips</td>
            <td>the bit of A stays</td>
          </tr>
        </tbody>
      </table>

      <h2>AND: keep some bits, clear the others</h2>
      <p>
        <code>AND</code> keeps the bits where the mask has a 1 and clears all others. So <code>and #%00001111</code>{' '}
        keeps the low four bits, the low hex digit, and clears the high four:
      </p>
      <CodeBlock>{`
    lda #$3C        ; %00111100
    and #%00001111  ; keep bits 0-3
                    ; A = %00001100 = $0C
`}</CodeBlock>
      <p>
        Clearing low bits rounds a number down. Each bit you clear at the bottom makes the result a multiple of a
        bigger power of two:
      </p>
      <CodeBlock>{`
    lda posx        ; 75 = %01001011
    and #%11110000  ; 64 = %01000000: rounded down to a multiple of 16
`}</CodeBlock>
      <p>
        And keeping the low bits gives the remainder of a division by a power of two, because the high bits are the
        whole multiples. <code>and #%00000111</code> is “mod 8”: 75 AND 7 is 3, and 75 = 9 × 8 + 3. Together with{' '}
        <code>LSR</code> from the <a href={lessonUrl('shift-and-rotate')}>previous lesson</a>, which gives the quotient,
        that's a complete division by 8, without any loop.
      </p>
      <p>
        To clear one bit, <code>AND</code> with a mask that has a 0 there and 1s everywhere else. To clear bit 3:
      </p>
      <CodeBlock>{`
    and #%11110111  ; clear bit 3, keep the rest
`}</CodeBlock>

      <h2>Testing a bit</h2>
      <p>
        <code>AND</code> with a single 1 in the mask clears everything except that one bit. Then the result is 0 if the
        bit was 0, and not 0 if it was 1. The Z flag says which, so a <code>BEQ</code> or <code>BNE</code> can follow
        right away. On the Turtle Chip, bit 6 of <code>STATUS</code> says whether the pen is down:
      </p>
      <CodeBlock>{`
    lda STATUS
    and #%01000000  ; only bit 6 is left
    bne pen_down    ; not 0: the bit was 1
`}</CodeBlock>
      <p>
        The Pixel Chip's keypad works the same way. <code>KEYS_LO</code> has one bit per key, and{' '}
        <code>and #%00100000</code> picks out key 5. Interrupt handlers do it with <code>IRQ_FLAGS</code>, to find out
        which event happened.
      </p>

      <h2>ORA: set bits</h2>
      <p>
        <code>ORA</code> sets the bits where the mask has a 1 and leaves the others alone. That's how you switch
        something on without touching its neighbours:
      </p>
      <CodeBlock>{`
    lda IRQ_ENABLE
    ora #IRQ_TIMER  ; also allow the timer event
    sta IRQ_ENABLE  ; the events that were on stay on
`}</CodeBlock>
      <p>
        <code>AND</code> and <code>ORA</code> often work as a pair: first clear a group of bits, then put new ones in.
        This moves a position to the middle of its 16-pixel cell, at 8, 24, 40 and so on:
      </p>
      <CodeBlock>{`
    lda posx        ; 75 = %01001011
    and #%11110000  ; 64: the left edge of the cell
    ora #%00001000  ; 72: plus 8, the middle
`}</CodeBlock>
      <p>
        The <code>ORA</code> works like adding 8 here, but it needs no <code>CLC</code> and can't carry: the bits it
        sets are the ones <code>AND</code> just cleared.
      </p>

      <h2>EOR: flip bits</h2>
      <p>
        <code>EOR</code> flips the bits where the mask has a 1. Doing it twice flips them back, so <code>EOR</code> is
        the instruction for anything that toggles. Reading <code>PEN</code> gives 1 when the pen is down, so this
        lifts the pen if it's down, and puts it down if it's up:
      </p>
      <CodeBlock>{`
    lda PEN
    eor #1          ; 1 becomes 0, 0 becomes 1
    sta PEN
`}</CodeBlock>
      <p>
        <code>eor #%11111111</code> flips all eight bits. That's the first step of negating a number, from the{' '}
        <a href={lessonUrl('signed-numbers')}>Signed numbers</a> lesson. The Pixel Chip draws its sprites with{' '}
        <code>EOR</code> too: drawing a sprite twice in the same place erases it again.
      </p>
      <p>
        <code>EOR</code> also compares bits: the result has a 1 wherever two bytes differ. If it's 0, they are equal.
      </p>

      <h2>BIT: test without changing A</h2>
      <p>
        <code>AND</code> overwrites A with the result. Often you only want the answer. <code>BIT</code> tests a byte in
        memory and changes only the flags:
      </p>
      <ul>
        <li>
          <b>N</b> becomes bit 7 of the byte, and <b>V</b> becomes bit 6 of the byte. A plays no part in these two.
        </li>
        <li>
          <b>Z</b> is set if A AND the byte is 0, just like after <code>AND</code>. But A keeps its value.
        </li>
      </ul>
      <p>
        Bits 7 and 6 are the easiest to test, because <code>BIT</code> copies them straight into flags you can branch
        on. That's why chips like to put their most important bits there. <code>STATUS</code> has “at the edge” in bit 7
        and “pen down” in bit 6:
      </p>
      <CodeBlock>{`
    bit STATUS
    bmi at_edge     ; N = bit 7
    bvs pen_down    ; V = bit 6
`}</CodeBlock>
      <p>For any other bit, put a mask in A first. A stays as it is, so the same mask can test several bytes:</p>
      <CodeBlock>{`
    lda #IRQ_TIMER  ; the mask
    bit IRQ_FLAGS
    bne timer       ; Z = 0: the timer bit is set
`}</CodeBlock>
      <p>
        <code>BIT</code> only has two address modes, zero page and absolute. There's no <code>bit #value</code> and no{' '}
        <code>bit table,x</code> on the 6502.
      </p>

      <h2>Bits with names</h2>
      <p>
        A mask like <code>%00100000</code> says nothing about what it's for. Give it a name with a constant, and the code
        explains itself. The chips do this for you: <code>IRQ_FRAME</code> is just the number <code>%00000001</code>,
        and <code>IRQ_TIMER</code> is <code>%00001000</code>.
      </p>
      <CodeBlock>{`
KEY_JUMP = %00100000

    lda KEYS_LO
    and #KEY_JUMP
`}</CodeBlock>
      <p>
        ca65 can combine such constants while it assembles, with <code>|</code> for or, <code>&</code> for and,{' '}
        <code>^</code> for exclusive or and <code>~</code> to flip all bits:
      </p>
      <CodeBlock>{`
    lda #IRQ_FRAME | IRQ_TIMER  ; %00001001, worked out by ca65
    sta IRQ_ENABLE
    and #<~IRQ_TIMER            ; %11110111: clear the timer bit
`}</CodeBlock>
      <p>
        Don't mix up the two kinds. <code>|</code> and <code>~</code> are calculated by the assembler, once, from numbers
        it already knows. <code>ORA</code> and <code>EOR</code> are instructions that run in your program, on whatever is
        in A at the time. <code>~IRQ_TIMER</code> is a negative number, so the <code>&lt;</code> takes its low byte.
      </p>

      <h2>Try it</h2>
      <p>
        Click the bits of A and of the mask, then pick an instruction. Try <code>AND</code> with the mask{' '}
        <code>%00001111</code>, then click “invert the mask” to keep the other half instead. With <code>BIT</code>, A
        stays the same and only the flags change.
      </p>
      <LogicPlayground />

      <h2>Summary</h2>
      <ul>
        <li>
          <code>AND</code>, <code>ORA</code> and <code>EOR</code> work on each bit of A on its own, with a mask. Where the
          mask is 1, <code>AND</code> keeps, <code>ORA</code> sets and <code>EOR</code> flips. Where it is 0,{' '}
          <code>AND</code> clears and the other two keep.
        </li>
        <li>
          <code>AND</code> with one bit set tests that bit: <code>BEQ</code> if it was 0, <code>BNE</code> if it was 1.
          <code> AND</code> with low bits set gives the remainder after dividing by a power of two.
        </li>
        <li>
          <code>BIT</code> tests a byte without changing A: N = bit 7, V = bit 6, Z = 1 if A AND the byte is 0.
        </li>
        <li>
          Name your masks with constants. <code>|</code>, <code>&</code>, <code>^</code> and <code>~</code> combine them
          while assembling, <code>ORA</code>, <code>AND</code> and <code>EOR</code> while the program runs.
        </li>
      </ul>
    </>
  )
}
