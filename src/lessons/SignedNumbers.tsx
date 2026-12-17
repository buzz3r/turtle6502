import { CodeBlock } from './CodeBlock'
import { SignedByte } from './NumberWidgets'

export function SignedNumbers() {
  return (
    <>
      <p className="lead">
        A byte holds a number from 0 to 255. There are no negative numbers in it, and the 6502 has no special type for
        them. Instead, programs agree to read some bytes differently: $FF can mean 255, or it can mean −1. The CPU
        doesn't know which one you meant. You decide.
      </p>

      <h2>Counting backwards past zero</h2>
      <p>
        Think of a car's odometer with only two hex digits. Count down from $02 and you get $01, $00, and then the
        digits roll over to $FF. So it makes sense to call $FF “−1”, $FE “−2”, and so on, all the way down:
      </p>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Byte</th>
            <th>Bits</th>
            <th>Unsigned</th>
            <th>Signed</th>
          </tr>
        </thead>
        <tbody>
          {[0x7f, 0x01, 0x00, 0xff, 0xfe, 0x81, 0x80].map((v) => (
            <tr key={v}>
              <td>
                <code>${v.toString(16).toUpperCase().padStart(2, '0')}</code>
              </td>
              <td>
                <code>%{v.toString(2).padStart(8, '0')}</code>
              </td>
              <td>{v}</td>
              <td>{v >= 0x80 ? v - 256 : v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        This is called <em>two's complement</em>. The 256 byte values are split in half: $00 to $7F are 0 to 127, as
        before, and $80 to $FF stand for −128 to −1. A signed byte is the unsigned value minus 256 whenever bit 7 is
        set.
      </p>

      <h2>Bit 7 is the sign</h2>
      <p>
        Look at the bits column: every negative number starts with a 1, every positive one with a 0. So bit 7 tells you
        the sign, and the 6502 keeps a copy of it in the <b>N</b> (negative) flag. Every load, every arithmetic
        instruction and every shift sets N from bit 7 of its result.
      </p>
      <p>
        Two branches test it: <code>BMI</code> (branch if minus) jumps when N is 1, <code>BPL</code> (branch if plus)
        when it's 0. That makes sorting positive from negative values cheap. There's no compare needed:
      </p>
      <CodeBlock>{`
    lda signals,x
    bmi gap         ; bit 7 set: a negative value
    ; ... here A is 0 to 127
`}</CodeBlock>
      <p>
        ca65 won't store a negative number in a byte directly, because −8 isn't between 0 and 255. Ask for the low byte
        of −8 instead, which is its two's complement form, $F8:
      </p>
      <CodeBlock>{`
    .byte 6, <-8, 6     ; $06, $F8, $06
    lda #<-1            ; A = $FF
`}</CodeBlock>

      <h2>Turning −8 into 8</h2>
      <p>
        To negate a number, flip all of its bits and add 1. <code>EOR #$FF</code> flips every bit of A. Then{' '}
        <code>CLC</code> and <code>ADC #1</code> add the one:
      </p>
      <CodeBlock>{`
    eor #$ff        ; $F8 (-8) becomes $07
    clc
    adc #1          ; $07 becomes $08: 8
`}</CodeBlock>
      <p>
        Why does that work? A number plus its flipped self always has every bit set: $F8 + $07 = $FF, which is −1. So
        the flipped number is −1 − x, and adding 1 gives −x. It works in both directions: negating 8 gives −8.
      </p>
      <p>
        There's one exception. −128 ($80) has no positive partner, because +128 doesn't fit. Negate it and you get $80
        again.
      </p>

      <h2>The same addition for both</h2>
      <p>
        The nice thing about two's complement is that the CPU needs no separate instructions for signed numbers.{' '}
        <code>ADC</code> adds the bits, and the answer is right whichever way you read them:
      </p>
      <table className="calc-table">
        <thead>
          <tr>
            <th></th>
            <th>Bytes</th>
            <th>Unsigned</th>
            <th>Signed</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>A</td>
            <td>
              <code>$05</code>
            </td>
            <td>5</td>
            <td>5</td>
          </tr>
          <tr>
            <td>
              <code>ADC</code>
            </td>
            <td>
              <code>$FD</code>
            </td>
            <td>253</td>
            <td>−3</td>
          </tr>
          <tr>
            <td>result</td>
            <td>
              <code>$02</code>, C = 1
            </td>
            <td>258, too big: the carry says so</td>
            <td>2, correct</td>
          </tr>
        </tbody>
      </table>
      <p>
        Read as unsigned, the carry tells you the sum didn't fit. Read as signed, the result is just right and the
        carry means nothing. That's also why turning the turtle by 240 turns it 16 units to the left: 240 is −16.
      </p>

      <h2>When a signed result doesn't fit: the V flag</h2>
      <p>
        Signed bytes only go up to 127. Add 100 and 50 and the bits say $96, which is −106 when read as signed. The
        carry doesn't notice, because 150 is fine as an unsigned number. For that, the 6502 has the <b>V</b> (overflow)
        flag. <code>ADC</code> and <code>SBC</code> set it when the signed result is wrong: two positives that give a
        negative, or two negatives that give a positive.
      </p>
      <CodeBlock>{`
    clc
    lda #100
    adc #50         ; A = $96, C = 0, V = 1
    bvs too_big     ; signed overflow
`}</CodeBlock>
      <p>
        So the rule is: for unsigned numbers watch C, for signed numbers watch V. <code>BVS</code> and <code>BVC</code>{' '}
        branch on it. <code>CLV</code> clears it. There's no instruction to set it: only <code>ADC</code>,{' '}
        <code>SBC</code> and <code>BIT</code> can, and <code>PLP</code> and <code>RTI</code> when they bring back
        saved flags.
      </p>

      <h2>Careful with comparisons</h2>
      <p>
        <code>CMP</code> followed by <code>BCC</code> or <code>BCS</code> always compares as unsigned. To{' '}
        <code>CMP</code>, −1 is $FF, the biggest byte there is, so it counts as larger than 1. When your values can be
        negative, test the sign with <code>BMI</code> first, or keep the numbers in a range where they're all positive.
      </p>

      <h2>Try it</h2>
      <p>
        Click the bits to set a byte. Bit 7, on the left, is the sign. Then negate it in two steps, or in one go.
        Try $80, and try 0.
      </p>
      <SignedByte />

      <h2>Summary</h2>
      <ul>
        <li>
          In two's complement, $00–$7F are 0 to 127 and $80–$FF are −128 to −1. Whether a byte is signed is up to your
          program.
        </li>
        <li>
          Bit 7 is the sign. Loads and arithmetic copy it into N, and <code>BMI</code>/<code>BPL</code> branch on it.
        </li>
        <li>
          Negate with <code>EOR #$FF</code>, then <code>CLC</code>, <code>ADC #1</code>. In ca65, write{' '}
          <code>{'<-8'}</code> for the byte −8.
        </li>
        <li>
          <code>ADC</code> and <code>SBC</code> work for both. C reports unsigned overflow, V signed overflow.
        </li>
        <li>
          <code>CMP</code> compares as unsigned, so −1 looks bigger than 1.
        </li>
      </ul>
    </>
  )
}
