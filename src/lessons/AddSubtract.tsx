import { CodeBlock } from './CodeBlock'
import { CarryChain } from './NumberWidgets'

export function AddSubtract() {
  return (
    <>
      <p className="lead">
        The 6502 has exactly two instructions for arithmetic: <code>ADC</code> adds and <code>SBC</code> subtracts.
        Both work on single bytes, and both use the carry flag. That carry is what lets you work with numbers of any
        size, one byte at a time.
      </p>

      <h2>ADC always adds the carry</h2>
      <p>
        <code>ADC</code> means “add with carry”. It doesn't just add a value to A: it adds the value <em>and</em> the
        carry flag. There's no plain add instruction. So before a single addition, clear the carry with{' '}
        <code>CLC</code>, or you might add 1 more than you wanted:
      </p>
      <CodeBlock>{`
    clc             ; nothing to carry in
    lda length
    adc #10         ; A = length + 10 + 0
`}</CodeBlock>
      <p>
        Afterwards, the carry holds whatever didn't fit. A byte goes up to 255, so 200 + 100 leaves 44 in A, and the
        carry is set to say that 256 is missing. If the sum fits, the carry is clear.
      </p>

      <h2>Bigger numbers: add like on paper</h2>
      <p>
        On paper, you add the ones column first. If it goes over 9, you write down the last digit and carry 1 into the
        tens column. A 16-bit number is two “columns” of one byte each, and the 6502 does exactly the same: add the low
        bytes, and the carry from that goes into the high bytes.
      </p>
      <p>
        That's why <code>ADC</code> adds the carry. The <code>CLC</code> comes once, before the low byte. Every further
        byte uses the carry left by the one before:
      </p>
      <CodeBlock>{`
    clc
    lda posx        ; low byte
    adc #36
    sta posx
    lda posx+1      ; high byte
    adc #0          ; just the carry from the low byte
    sta posx+1
`}</CodeBlock>
      <p>
        With posx = 248, the low byte gives 248 + 36 = 284. That's $1C with the carry set. The high byte becomes 0 + 0 +
        1 = 1, so posx is now $011C, which is 284. Adding <code>#0</code> to the high byte is how you add a single byte
        to a bigger number. To add two 16-bit numbers, add the second number's high byte there instead.
      </p>
      <p>
        A third byte just adds another <code>LDA</code>/<code>ADC</code>/<code>STA</code>, and so on. Always start at
        the low byte, because that's where the carry starts.
      </p>

      <h2>SBC subtracts, and borrows through the carry</h2>
      <p>
        <code>SBC</code> means “subtract with carry”, and here the carry works backwards. A <em>set</em> carry means
        “nothing borrowed”. A clear carry means a borrow is pending, and <code>SBC</code> subtracts 1 extra. So before
        a subtraction, set the carry with <code>SEC</code>:
      </p>
      <CodeBlock>{`
    sec             ; no borrow yet
    lda length
    sbc #10         ; A = length - 10
`}</CodeBlock>
      <p>Afterwards, the carry tells you whether the result fit:</p>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Subtraction</th>
            <th>A after</th>
            <th>Carry</th>
            <th>Meaning</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>35 − 10</td>
            <td>25</td>
            <td>1</td>
            <td>no borrow, the result is 0 or more</td>
          </tr>
          <tr>
            <td>10 − 10</td>
            <td>0</td>
            <td>1</td>
            <td>no borrow</td>
          </tr>
          <tr>
            <td>5 − 10</td>
            <td>251</td>
            <td>0</td>
            <td>borrowed: the result went below zero and wrapped</td>
          </tr>
        </tbody>
      </table>
      <p>
        That makes the carry a ready-made loop condition. Keep subtracting while there was no borrow, and you never
        need a <code>CMP</code>:
      </p>
      <CodeBlock>{`
loop:
    sta FORWARD
    sec
    sbc #10
    bcs loop        ; carry set: no borrow, keep going
`}</CodeBlock>
      <p>
        Multi-byte subtraction works like multi-byte addition: <code>SEC</code> once, then <code>SBC</code> the low
        bytes, then the high bytes. The borrow travels upwards through the carry. If the carry is clear at the end, the
        second number was larger.
      </p>

      <h2>Comparing numbers</h2>
      <p>
        <code>CMP</code> is a subtraction that throws away the result and keeps only the flags. It always starts with no
        borrow, so it needs no <code>SEC</code>. Afterwards, Z is set if the two were equal, and C is set if A was
        greater or equal.
      </p>
      <p>
        <code>CMP</code> only handles one byte, and it ignores the carry coming in, so it can't be chained. To compare
        16-bit numbers, subtract them with <code>SEC</code> and <code>SBC</code>, and ignore the result. Only the carry
        at the end matters:
      </p>
      <CodeBlock>{`
    sec             ; is posx < 320?
    lda posx
    sbc #<320       ; low byte of 320
    lda posx+1
    sbc #>320       ; high byte of 320
    bcc post        ; carry clear: posx < 320
`}</CodeBlock>
      <p>
        <code>{'<320'}</code> and <code>{'>320'}</code> ask ca65 for the low and high byte of 320, so you don't have to
        work out $40 and $01 yourself.
      </p>

      <h2>Try it</h2>
      <p>
        Enter two numbers and watch the carry pass from the low byte to the high byte. Try 248 + 36, then 300 − 320.
        Then try 255 + 1, where the carry does all the work.
      </p>
      <CarryChain />

      <h2>Summary</h2>
      <ul>
        <li>
          <code>ADC</code> adds a value and the carry, <code>SBC</code> subtracts a value and the inverted carry. Start an
          addition with <code>CLC</code> and a subtraction with <code>SEC</code>.
        </li>
        <li>
          After <code>ADC</code>, a set carry means the sum didn't fit. After <code>SBC</code>, a clear carry means a
          borrow: the result went below zero.
        </li>
        <li>Work on multi-byte numbers from the low byte up. The carry links the bytes.</li>
        <li>
          <code>CMP</code> compares single bytes. For bigger numbers, subtract with <code>SEC</code>/<code>SBC</code>{' '}
          and look only at the carry.
        </li>
      </ul>
    </>
  )
}
