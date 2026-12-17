import { url } from '../paths'
import { CodeBlock } from './CodeBlock'
import { lessonUrl } from './lessons'

export function FirstSteps() {
  return (
    <>
      <p className="lead">
        A 6502 program is a list of small instructions. Each one does very little: copy a byte, add two numbers, jump
        somewhere else. This lesson covers the instructions and the assembler syntax every program needs, and the
        exercises after it let you try them out on the turtle.
      </p>

      <h2>Registers and memory</h2>
      <p>
        The 6502 has three registers for your data, one byte each. <b>A</b>, the accumulator, is where arithmetic and
        logic happen. <b>X</b> and <b>Y</b> are mostly for counting and for picking an entry out of a table.
      </p>
      <p>
        Everything else is in <em>memory</em>: 65,536 bytes, each with its own address from <code>$0000</code> to{' '}
        <code>$FFFF</code>. Your program is in memory, and so is its data. Some addresses aren't memory at all, but a
        chip: on this machine, writing to <code>$D003</code> raises or lowers the turtle's pen. The Turtle Chip's
        registers have names like <code>PEN</code> and <code>FORWARD</code>, so you don't need to remember the addresses.
      </p>

      <h2>Load and store</h2>
      <p>
        A <em>load</em> copies a byte into a register. A <em>store</em> copies a register into memory. There's one of
        each for every register: <code>LDA</code>, <code>LDX</code>, <code>LDY</code> and <code>STA</code>,{' '}
        <code>STX</code>, <code>STY</code>.
      </p>
      <CodeBlock>{`
    lda #60         ; A = 60
    sta FORWARD     ; write A to FORWARD: the turtle walks 60 pixels
    ldx #64
    stx TURN        ; turn right by a quarter: a full turn is 256
`}</CodeBlock>
      <p>
        A store copies: A still holds 60 afterwards, and you can store it again somewhere else. There's no instruction
        that copies straight from one address to another. It always goes through a register.
      </p>
      <p>
        Watch the <code>#</code>. With it, the number itself is loaded. Without it, the number is an address, and the
        byte stored there is loaded:
      </p>
      <table className="calc-table">
        <tbody>
          <tr>
            <td>
              <code>lda #5</code>
            </td>
            <td>A = 5</td>
          </tr>
          <tr>
            <td>
              <code>lda 5</code>
            </td>
            <td>A = the byte at address 5</td>
          </tr>
          <tr>
            <td>
              <code>lda FRAME</code>
            </td>
            <td>A = the byte at FRAME: the frame counter</td>
          </tr>
        </tbody>
      </table>
      <p>
        So: <code>#</code> when you mean the value, no <code>#</code> when you mean a place. A store always writes to
        a place, so <code>STA</code> never has a <code>#</code>. The lesson{' '}
        <a href={lessonUrl('address-modes')}>Values and addresses</a> goes into the details.
      </p>

      <h2>Moving values between registers</h2>
      <p>
        Four <em>transfers</em> copy one register into another: <code>TAX</code> (A to X), <code>TAY</code> (A to Y),{' '}
        <code>TXA</code> (X to A) and <code>TYA</code> (Y to A). There's no transfer between X and Y: go through A.
        Transfers are useful because only A can do arithmetic:
      </p>
      <CodeBlock>{`
    txa             ; A = X
    clc
    adc #10         ; A = X + 10
    tax             ; and back into X
`}</CodeBlock>

      <h2>Counting up and down</h2>
      <p>
        <code>INX</code> and <code>INY</code> add 1 to X or Y, <code>DEX</code> and <code>DEY</code> subtract 1.{' '}
        <code>INC</code> and <code>DEC</code> do the same to a byte in memory, without a register:
      </p>
      <CodeBlock>{`
    inc count       ; the byte at count goes up by 1
    dex             ; X goes down by 1
`}</CodeBlock>
      <p>
        A byte wraps around: 255 + 1 is 0, and 0 − 1 is 255. There's no <code>INC A</code> on the 6502. To add 1 to
        A, use <code>CLC</code> and <code>ADC #1</code>, from the{' '}
        <a href={lessonUrl('add-subtract')}>Adding and subtracting</a> lesson.
      </p>

      <h2>Flags: what the last result was like</h2>
      <p>
        Next to the registers, the 6502 keeps a few <em>flags</em>, one bit each. Most instructions that produce a
        value set two of them:
      </p>
      <ul>
        <li>
          <b>Z</b> (zero) is 1 if the result was 0.
        </li>
        <li>
          <b>N</b> (negative) is a copy of bit 7 of the result.
        </li>
      </ul>
      <p>
        Loads, transfers, <code>INX</code>, <code>DEX</code>, <code>INC</code> and the rest all set Z and N. Stores
        don't. Two more flags come with arithmetic: <b>C</b> (carry), which <code>CLC</code> clears and{' '}
        <code>SEC</code> sets, and <b>V</b> (overflow). Each instruction on the{' '}
        <a href={url('instructions')}>instructions page</a> lists the flags it changes.
      </p>

      <h2>Branches and loops</h2>
      <p>
        A <em>branch</em> jumps only if a flag is set or clear. <code>BEQ</code> (branch if equal) jumps if Z = 1,{' '}
        <code>BNE</code> (branch if not equal) if Z = 0. <code>BMI</code> and <code>BPL</code> test N, and{' '}
        <code>BCS</code>, <code>BCC</code>, <code>BVS</code> and <code>BVC</code> test C and V. Together with a counter,
        that's a loop:
      </p>
      <CodeBlock>{`
    ldx #4          ; 4 sides
side:
    lda #50
    sta FORWARD
    lda #64
    sta TURN
    dex             ; Z = 1 once X reaches 0
    bne side        ; not yet: once more
    brk             ; stop
`}</CodeBlock>
      <p>
        Counting down to 0 is the cheapest loop, because <code>DEX</code> sets Z by itself. To count up to a number,
        compare with <code>CPX</code> (or <code>CMP</code> for A, <code>CPY</code> for Y): it sets Z if the two are
        equal.
      </p>
      <CodeBlock>{`
    ldx #0
loop:
    ; ...
    inx
    cpx #10         ; Z = 1 if X = 10
    bne loop
`}</CodeBlock>
      <p>
        <code>JMP</code> jumps always, without a condition. <code>BRK</code> stops the program here.{' '}
        <code>NOP</code> (no operation) does nothing for 2 cycles: a placeholder, or a tiny pause.
      </p>

      <h2>The assembler</h2>
      <p>
        You don't write the bytes of the program yourself. The assembler, ca65, turns your text into them, and it
        understands more than the instructions:
      </p>
      <CodeBlock>{`
count = $10         ; a constant: a name for a number
SIDE  = 50

    lda #SIDE       ; the same as lda #50
    sta count       ; the same as sta $10

square:             ; a label: the name of this address
    ldx #4
@loop:              ; a local label: only valid up to the next label
    dex
    bne @loop
    rts

lengths: .byte 10, 20, $1E, %00101000   ; bytes of data
`}</CodeBlock>
      <ul>
        <li>
          Numbers: <code>40</code> is decimal, <code>$28</code> is hex and <code>%00101000</code> is binary. All three are
          the same number.
        </li>
        <li>
          A label names the address where the next instruction or data byte ends up. Branches and jumps go to labels.
        </li>
        <li>
          <code>name = value</code> is a constant. It produces no bytes: the assembler only replaces the name with the
          number. It's a good way to give names to zero page variables.
        </li>
        <li>
          <code>.byte</code> and <code>.word</code> put data into the program, for tables and texts.
        </li>
        <li>Everything after a semicolon is a comment.</li>
      </ul>
      <p>
        The <a href={url('instructions')}>instructions page</a> lists every instruction and every piece of syntax with
        an example.
      </p>

      <h2>Summary</h2>
      <ul>
        <li>A, X and Y hold one byte each. Memory has 65,536 bytes, and some addresses are the chip's registers.</li>
        <li>
          <code>LDA</code>/<code>LDX</code>/<code>LDY</code> load, <code>STA</code>/<code>STX</code>/<code>STY</code>{' '}
          store. <code>#</code> means “this value”, no <code>#</code> means “the byte at this address”.
        </li>
        <li>
          <code>TAX</code>, <code>TAY</code>, <code>TXA</code> and <code>TYA</code> copy between registers.{' '}
          <code>INX</code>, <code>DEX</code>, <code>INC</code>, <code>DEC</code> and friends count.
        </li>
        <li>
          Results set Z and N. Branches like <code>BNE</code> test them, and a counter with <code>DEX</code> and{' '}
          <code>BNE</code> makes a loop.
        </li>
      </ul>
    </>
  )
}
