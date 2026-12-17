import { CodeBlock } from './CodeBlock'
import { lessonUrl } from './lessons'

export function Division() {
  return (
    <>
      <p className="lead">
        The 6502 can't divide, and it doesn't know that people count in tens. This lesson builds both: a division by
        any number, the decimal digits of a byte, and a way to make the CPU count in decimal itself.
      </p>

      <h2>Dividing by subtracting</h2>
      <p>
        Dividing by 2, 4, 8 … is easy: that's <code>LSR</code>, from the{' '}
        <a href={lessonUrl('shift-and-rotate')}>shifting lesson</a>. For any other number, go back to what division
        means. How many times does 10 fit into 73? Take 10 away until you can't, and count:
      </p>
      <CodeBlock>{`
; A = A / 10: X = the quotient, A = the remainder.
div10:
    ldx #0
    sec
@loop:
    sbc #10
    bcc @done       ; went below zero: one subtraction too many
    inx             ; it fitted once more
    bcs @loop       ; the carry is still set: always jumps
@done:
    adc #10         ; undo the last one: that's the remainder
    rts
`}</CodeBlock>
      <p>
        73 gives 7 rounds that fit and one that doesn't, so X = 7, and A is back at 3. The <code>SEC</code> only comes
        once: as long as a subtraction fits, it leaves the carry set for the next one. The <code>ADC</code> at the end
        runs with the carry clear, so it adds exactly 10.
      </p>
      <p>
        This is short and easy to check. Its only problem is speed: dividing 255 by 10 takes 26 rounds, and dividing by
        1 would take 256.
      </p>

      <h2>Long division, like on paper</h2>
      <p>
        On paper, you don't subtract 10 again and again either. You go through the number one digit at a time, from
        the left: bring down the next digit, see how often the divisor fits into what you have, write that down as the
        next digit of the result, keep the rest.
      </p>
      <p>
        In binary, the same method gets simpler, because each digit of the result can only be 0 or 1: the divisor
        fits once, or not at all. So every step is a single compare and maybe one subtraction, and a byte always takes
        exactly 8 steps:
      </p>
      <CodeBlock>{`
; num = num / div, A = the remainder. For divisors up to 128.
divide:
    lda #0          ; the remainder so far
    ldx #8          ; 8 bits
@loop:
    asl num         ; bring down the next bit of num ...
    rol a           ; ... into the remainder
    cmp div
    bcc @next       ; the divisor doesn't fit: this result bit is 0
    sbc div         ; it fits: take it away (the carry is set)
    inc num         ; and this result bit is 1
@next:
    dex
    bne @loop
    rts
`}</CodeBlock>
      <p>
        <code>ASL num</code> pushes the top bit of <code>num</code> into the carry, and <code>ROL A</code> catches it at
        the bottom of the remainder. That's “bring down the next digit”. The <code>ASL</code> also frees bit 0 of{' '}
        <code>num</code>, and <code>INC</code> puts a result bit of 1 there. After 8 steps, every bit of the number has
        moved out at the top, and every bit of the result has come in at the bottom: <code>num</code> holds the result,
        and A the remainder.
      </p>
      <p>
        One limit: the remainder is always smaller than the divisor, and <code>ROL</code> doubles it. With a divisor
        above 128 it could go past 255. Dividing by 10 is fine.
      </p>

      <h2>From a byte to decimal digits</h2>
      <p>
        To show a number, a program needs its decimal digits. Divide by 10, and the remainder is the last digit. Divide
        what's left by 10 again, and the remainder is the digit before it:
      </p>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Number</th>
            <th>÷ 10</th>
            <th>Remainder</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>173</td>
            <td>17</td>
            <td>3, the ones</td>
          </tr>
          <tr>
            <td>17</td>
            <td>1</td>
            <td>7, the tens</td>
          </tr>
          <tr>
            <td>1</td>
            <td>0</td>
            <td>1, the hundreds</td>
          </tr>
        </tbody>
      </table>
      <p>
        The digits come out backwards, ones first. So either store them from the right to the left, or draw them from
        right to left. A byte has at most three digits, and two bytes at most five.
      </p>

      <h2>Counting in decimal: BCD</h2>
      <p>
        For a score, there's a shortcut: never use binary at all. In <em>binary-coded decimal</em> (BCD), each half of
        a byte holds one decimal digit, 0 to 9. The byte <code>$42</code> then simply means 42, and you can read the
        digits off the hex digits. A byte holds 00 to 99, two bytes 0000 to 9999.
      </p>
      <p>
        Ordinary binary addition gets BCD wrong: <code>$19</code> + 1 is <code>$1A</code>, and A isn't a decimal digit.
        That's what the D flag is for. After <code>SED</code> (set decimal), <code>ADC</code> and <code>SBC</code> work
        in decimal: <code>$19</code> + 1 gives <code>$20</code>. <code>CLD</code> (clear decimal) switches back:
      </p>
      <CodeBlock>{`
    sed             ; decimal mode on
    clc
    lda score
    adc #$15        ; add 15 points: the number 15 in BCD is $15
    sta score
    lda score+1     ; the next two digits get the carry
    adc #0
    sta score+1
    cld             ; back to binary
`}</CodeBlock>
      <p>
        The carry works as you'd expect: going past 99 sets it, so the hundreds go into the next byte. To draw the
        score, take each byte apart into its two digits: four <code>LSR</code> give the left digit, and{' '}
        <code>and #$0F</code> keeps the right one, as in the <a href={lessonUrl('bits-and-masks')}>Bits and masks</a>{' '}
        lesson. No division needed.
      </p>
      <p>A few things to watch out for in decimal mode:</p>
      <ul>
        <li>
          Only <code>ADC</code> and <code>SBC</code> work in decimal. <code>INC</code>, <code>INX</code>,{' '}
          <code>DEC</code> and the others still count in binary: <code>INC</code> turns <code>$09</code> into{' '}
          <code>$0A</code>. To add 1, use <code>CLC</code> and <code>ADC #1</code>.
        </li>
        <li>
          Turn decimal mode off as soon as you're done. Every other addition in the program, like moving a sprite by 5
          pixels, would come out wrong: <code>$07</code> + 5 becomes <code>$12</code> in decimal, which is 18.
        </li>
        <li>
          On the 6502, the carry is right after a decimal <code>ADC</code>, but N and Z aren't always. Test the carry, or
          compare the result with <code>CMP</code>.
        </li>
        <li>
          An interrupt doesn't switch decimal mode off. If a handler adds numbers, it should start with{' '}
          <code>CLD</code>. <code>RTI</code> brings the old flags back, D included.
        </li>
      </ul>

      <h2>Which one when?</h2>
      <ul>
        <li>
          A number you calculate with, like a position or a speed, is best kept in binary. Divide it by 10 when you
          need to show it.
        </li>
        <li>
          A number you mostly show and only add to, like a score or a lap counter, is easiest in BCD. Then showing it
          costs nothing.
        </li>
      </ul>

      <h2>Summary</h2>
      <ul>
        <li>
          Divide by subtracting the divisor until it doesn't fit, counting as you go. It's simple, but slow for big
          results.
        </li>
        <li>
          Long division takes one step per bit: shift the next bit into the remainder with <code>ASL</code>/
          <code>ROL</code>, and subtract the divisor if it fits. A result bit of 1 goes in with <code>INC</code>.
        </li>
        <li>Dividing by 10 again and again gives the decimal digits, ones first.</li>
        <li>
          In BCD each half of a byte is one decimal digit. <code>SED</code> makes <code>ADC</code> and <code>SBC</code>{' '}
          count in decimal, <code>CLD</code> switches back. Other instructions stay binary.
        </li>
      </ul>
    </>
  )
}
