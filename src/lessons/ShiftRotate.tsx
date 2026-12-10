import { BitPlayground } from './BitPlayground'
import { CodeBlock } from './CodeBlock'
import { ShiftDiagram } from './ShiftDiagram'

export function ShiftRotate() {
  return (
    <>
      <p className="lead">
        The 6502 has no instruction to multiply or divide. What it has are four instructions that slide the bits of a
        byte one place sideways. With them, plus the carry flag, you can double, halve, and build up any multiplication
        you need.
      </p>

      <h2>Moving one place to the left doubles a number</h2>
      <p>
        In decimal, sliding every digit one place to the left and putting a 0 at the end multiplies by ten: 47 becomes
        470. Binary works the same way, except that each place is worth twice the one to its right instead of ten
        times. So sliding the bits one place to the left <em>doubles</em> the number.
      </p>
      <table className="bits-table">
        <tbody>
          <tr>
            <td>45</td>
            <td>
              <code>%00101101</code>
            </td>
          </tr>
          <tr>
            <td>90</td>
            <td>
              <code>%01011010</code>
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        <code>ASL</code> (arithmetic shift left) does exactly this. Every bit moves one place to the left, a 0 enters at
        bit 0, and bit 7, which has nowhere left to go, drops into the carry flag:
      </p>
      <ShiftDiagram op="ASL" value={0x2d} />
      <p>
        The carry tells you whether the doubled value still fits in a byte. Here it's 0, so 90 is the correct answer. If
        a 1 falls out, the real result is larger than 255: 180 doubled is 360, but the byte only keeps 104 and the
        carry holds the missing 256.
      </p>
      <ShiftDiagram op="ASL" value={0xb4} />

      <h2>Bigger numbers: ROL passes the carry on</h2>
      <p>
        A 16-bit number is two bytes, and doubling it means shifting all 16 bits. Shifting the low byte with{' '}
        <code>ASL</code> pushes its bit 7 into the carry. That bit belongs at bit 0 of the high byte, so the high byte
        needs a shift that takes its new bit 0 from the carry instead of using a 0.
      </p>
      <p>
        That's <code>ROL</code> (rotate left). It moves the bits left like <code>ASL</code>, but the old carry comes in
        at bit 0. Bit 7 still goes out into the carry:
      </p>
      <ShiftDiagram op="ROL" value={0x01} carry={1} />
      <p>
        Here is the whole 16-bit doubling of 436 ($01B4). First the low byte, then the high byte. The carry links them:
      </p>
      <div className="diagram-steps">
        <div>
          <span className="step">1</span> <code>ASL num</code> on the low byte
        </div>
        <ShiftDiagram op="ASL" value={0xb4} name="low byte" />
        <div>
          <span className="step">2</span> <code>ROL num+1</code> on the high byte
        </div>
        <ShiftDiagram op="ROL" value={0x01} carry={1} name="high byte" />
      </div>
      <p>
        The result is $0368, which is 872. In code, always start at the <strong>low</strong> byte. Each further byte
        just adds another <code>ROL</code>:
      </p>
      <CodeBlock>{`
    asl num         ; low byte: 0 in, bit 7 out to the carry
    rol num+1       ; middle byte: carry in, bit 7 out
    rol num+2       ; high byte (for a 24-bit number)
`}</CodeBlock>
      <p>
        If the carry is 1 after the last <code>ROL</code>, the result didn't fit in the bytes you have.
      </p>

      <h2>Multiplying by other numbers</h2>
      <p>
        Shifting twice multiplies by 4, three times by 8, and <em>n</em> times by 2<sup>n</sup>. For other factors,
        split them into powers of two and add the parts. Multiplying by ten comes up all the time, and 10 = 2 × (4 + 1):
      </p>
      <ol className="steps">
        <li>Keep a copy of the original number.</li>
        <li>Shift left twice: now you have 4 times the number.</li>
        <li>Add the original: 5 times.</li>
        <li>Shift left once more: 10 times.</li>
      </ol>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Step</th>
            <th>A</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>start</td>
            <td>23</td>
          </tr>
          <tr>
            <td>
              <code>ASL A</code>
            </td>
            <td>46</td>
          </tr>
          <tr>
            <td>
              <code>ASL A</code>
            </td>
            <td>92</td>
          </tr>
          <tr>
            <td>
              <code>ADC</code> original
            </td>
            <td>115</td>
          </tr>
          <tr>
            <td>
              <code>ASL A</code>
            </td>
            <td>230</td>
          </tr>
        </tbody>
      </table>
      <CodeBlock>{`
    sta orig        ; keep the original
    asl a           ; x 2
    asl a           ; x 4
    clc
    adc orig        ; x 5
    asl a           ; x 10
`}</CodeBlock>
      <p>
        Why ten? Because people type numbers one digit at a time. When someone types 3, 5, 8, the program starts at 0
        and, for each digit, multiplies what it has so far by ten and adds the digit: 3, then 35, then 358. That's
        bigger than a byte, so a real program does this with two-byte numbers, using <code>ASL</code>/<code>ROL</code>{' '}
        pairs and an addition that carries into the high byte.
      </p>

      <h2>Times ten with 16 bits</h2>
      <p>
        Here is that step for a 16-bit number <code>num</code>, low byte first in memory. The recipe is the same as for
        A: keep the original, double twice, add the original, double once more. Only each operation now covers two
        bytes. Every doubling is an <code>ASL</code> on the low byte followed by a <code>ROL</code> on the high byte,
        and the addition goes low byte first, with the carry passing on to the high byte:
      </p>
      <CodeBlock>{`
; num = num * 10. num and orig are 16 bits: low byte, then high byte.
    lda num         ; keep the original
    sta orig
    lda num+1
    sta orig+1

    asl num         ; x 2
    rol num+1
    asl num         ; x 4
    rol num+1

    clc             ; x 5: add the original
    lda num
    adc orig
    sta num
    lda num+1
    adc orig+1      ; plus the carry from the low byte
    sta num+1

    asl num         ; x 10
    rol num+1
`}</CodeBlock>
      <p>
        Then the new digit goes in. It's a single byte, so the high byte only needs the carry, which{' '}
        <code>ADC #0</code> adds:
      </p>
      <CodeBlock>{`
    clc             ; num = num + digit
    lda num
    adc digit
    sta num
    lda num+1
    adc #0          ; just the carry
    sta num+1
`}</CodeBlock>
      <p>
        Follow the typed 8 arriving after 35. Nothing reaches the high byte until the last doubling. There, bit 7 of
        $AF falls out of the low byte, and <code>ROL</code> catches it as bit 0 of the high byte:
      </p>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Step</th>
            <th>High byte</th>
            <th>Low byte</th>
            <th>num</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>start</td>
            <td>
              <code>$00</code>
            </td>
            <td>
              <code>$23</code>
            </td>
            <td>35</td>
          </tr>
          <tr>
            <td>× 2</td>
            <td>
              <code>$00</code>
            </td>
            <td>
              <code>$46</code>
            </td>
            <td>70</td>
          </tr>
          <tr>
            <td>× 4</td>
            <td>
              <code>$00</code>
            </td>
            <td>
              <code>$8C</code>
            </td>
            <td>140</td>
          </tr>
          <tr>
            <td>+ original: × 5</td>
            <td>
              <code>$00</code>
            </td>
            <td>
              <code>$AF</code>
            </td>
            <td>175</td>
          </tr>
          <tr>
            <td>× 10</td>
            <td>
              <code>$01</code>
            </td>
            <td>
              <code>$5E</code>
            </td>
            <td>350, the carry moved into the high byte</td>
          </tr>
          <tr>
            <td>+ digit 8</td>
            <td>
              <code>$01</code>
            </td>
            <td>
              <code>$66</code>
            </td>
            <td>358</td>
          </tr>
        </tbody>
      </table>
      <p>
        If the carry is set after any <code>ROL</code> or <code>ADC</code> on the high byte, the number has outgrown 16
        bits: anything above 65,535 needs a third byte.
      </p>

      <h2>Moving to the right halves a number</h2>
      <p>
        The other direction divides by two. <code>LSR</code> (logical shift right) moves every bit one place to the
        right. A 0 enters at bit 7, and bit 0 drops into the carry:
      </p>
      <ShiftDiagram op="LSR" value={0x5b} />
      <p>
        91 halved is 45 with 1 left over, and that's exactly what you get: 45 in A and the remainder, 1, in the carry.
        Bit 0 is 1 for every odd number, so <code>LSR</code> followed by <code>BCS</code> or <code>BCC</code> is also
        the quickest odd/even test.
      </p>
      <p>
        <code>ROR</code> (rotate right) is the mirror image of <code>ROL</code>. The old carry comes in at bit 7:
      </p>
      <ShiftDiagram op="ROR" value={0xb5} carry={1} />
      <p>
        For numbers of several bytes, a right shift has to start at the <strong>high</strong> byte, because bits travel
        downwards from there. Halving 437 ($01B5):
      </p>
      <div className="diagram-steps">
        <div>
          <span className="step">1</span> <code>LSR num+1</code> on the high byte
        </div>
        <ShiftDiagram op="LSR" value={0x01} name="high byte" />
        <div>
          <span className="step">2</span> <code>ROR num</code> on the low byte
        </div>
        <ShiftDiagram op="ROR" value={0xb5} carry={1} name="low byte" />
      </div>
      <p>
        That gives $00DA = 218, and the carry holds the remainder, 1. Again, every further byte adds one{' '}
        <code>ROR</code>, working downwards:
      </p>
      <CodeBlock>{`
    lsr num+1       ; high byte first: 0 in, bit 0 out to the carry
    ror num         ; low byte: carry in at bit 7
                    ; the carry is now the remainder
`}</CodeBlock>

      <h2>Shifting memory directly</h2>
      <p>
        Most arithmetic happens in A, but shifts and rotates can also work on a byte in memory, without loading it
        first. To make clear which one you mean, the accumulator version is written with <code>A</code> as its operand:
      </p>
      <CodeBlock>{`
    asl a           ; shift the accumulator
    asl value       ; shift the byte at "value" in memory
`}</CodeBlock>
      <p>
        On a byte in memory, the CPU reads it, shifts it and writes it back in one instruction. It's shorter and faster
        than doing the same in A, and it leaves A alone:
      </p>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Zero page byte</th>
            <th>Bytes</th>
            <th>Cycles</th>
            <th>Changes A</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>asl value</code>
            </td>
            <td>2</td>
            <td>5</td>
            <td>no</td>
          </tr>
          <tr>
            <td>
              <code>lda value</code> / <code>asl a</code> / <code>sta value</code>
            </td>
            <td>5</td>
            <td>8</td>
            <td>yes</td>
          </tr>
        </tbody>
      </table>
      <p>
        Memory shifts work with zero page, absolute and X-indexed addresses: <code>asl value</code>,{' '}
        <code>asl value,x</code>. There's no Y-indexed or indirect form.
      </p>
      <p>
        All four instructions set three flags from the result, whether it's in A or in memory. <b>Z</b> is set if the
        result is zero. <b>N</b> is a copy of the result's bit 7. <b>C</b> catches the bit that was pushed out.
      </p>

      <h2>“Logical” or “arithmetic”?</h2>
      <p>
        Why is one shift called <em>arithmetic</em> and the other <em>logical</em>? The bits move exactly as the
        diagrams show either way. The names are about what happens to a <em>signed</em> number.
      </p>
      <p>
        Shifting left usually keeps the sign. −3 is $FD, and <code>ASL</code> turns it into $FA, which is −6. Doubled,
        sign intact, so the shift is “arithmetic”. Shifting right with <code>LSR</code> always puts a 0 into bit 7, the
        sign bit. $FA becomes $7D, which is +125, not −3. That shift treats the byte as plain bits, so it's “logical”.
      </p>
      <p>
        To halve a signed number, copy its sign into the carry first, then rotate it back in at the top:
      </p>
      <CodeBlock>{`
    cmp #$80        ; carry = 1 if A is negative (A >= $80)
    ror a           ; halve, keeping the sign: $FA (-6) becomes $FD (-3)
`}</CodeBlock>

      <h2>Try it</h2>
      <p>
        Click the bits to set A, click C to flip the carry, then shift and rotate. Try doubling until a 1 falls out, or
        rotating nine times with <code>ROL</code>: A and the carry together form a ring of nine bits, so you end up
        where you started.
      </p>
      <BitPlayground />

      <h2>Summary</h2>
      <ul>
        <li>
          <code>ASL</code> doubles, <code>LSR</code> halves. The bit that's pushed out goes to the carry: on the left,
          it means overflow; on the right, it's the remainder.
        </li>
        <li>
          <code>ROL</code> and <code>ROR</code> bring the old carry in, which chains bytes together. Go left starting at
          the low byte (<code>ASL</code>, then <code>ROL</code>), and right starting at the high byte (
          <code>LSR</code>, then <code>ROR</code>).
        </li>
        <li>Shift several times to multiply by 4, 8, 16 …, and combine shifts with additions for factors like 10.</li>
        <li>
          All four work on A (<code>asl a</code>) or directly on memory (<code>asl value</code>), and set N, Z and C.
        </li>
      </ul>
    </>
  )
}
