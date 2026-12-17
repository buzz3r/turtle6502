import { CodeBlock } from './CodeBlock'
import { CallStepper } from './NumberWidgets'

export function Subroutines() {
  return (
    <>
      <p className="lead">
        A subroutine is a piece of code with a name that you can run from anywhere in your program, as often as you
        like. <code>JSR</code> goes there, <code>RTS</code> comes back. Between the two, the CPU has to remember where
        “back” is, and it keeps that on the stack.
      </p>

      <h2>JSR and RTS</h2>
      <p>
        <code>JMP</code> goes somewhere and forgets where it came from. <code>JSR</code> (jump to subroutine) first
        saves its return address, then jumps. At the end of the subroutine, <code>RTS</code> (return from subroutine)
        picks that address up again and continues right after the <code>JSR</code>:
      </p>
      <CodeBlock>{`
main:
    lda #30
    jsr square      ; draw a square of 30
    lda #60
    jsr square      ; and one of 60
    brk

; Draws a square. A = side length.
square:
    ldx #4
    ldy #64
@loop:
    sta FORWARD
    sty TURN
    dex
    bne @loop
    rts             ; back to whoever called
`}</CodeBlock>
      <p>
        The square is written once and used twice. Each <code>RTS</code> lands after the <code>JSR</code> that called
        it, so the program carries on with <code>LDA #60</code> the first time and <code>BRK</code> the second.
      </p>

      <h2>The stack</h2>
      <p>
        The return address goes onto the <em>stack</em>: page 1 of memory, $0100 to $01FF. The stack pointer SP holds
        the low byte of the next free address. It starts at $FF, at the top, and the stack grows downwards. A push
        writes a byte at $0100 + SP and then decrements SP. A pull increments SP and reads the byte there.
      </p>
      <p>
        <code>JSR</code> pushes two bytes, high byte first. There's one quirk: it pushes the address of its own{' '}
        <em>last byte</em>, not of the next instruction. <code>RTS</code> pulls the address and adds 1. It's a detail
        that only matters if you ever read the stack yourself, but you'll see it below.
      </p>

      <h2>Calls within calls</h2>
      <p>
        A subroutine can call another subroutine. Each <code>JSR</code> pushes one more return address on top, and each{' '}
        <code>RTS</code> takes the most recent one off. The last call made is always the first to return. That's why a
        stack is the right shape for this: the addresses come back off in reverse order, and every return goes to the
        right place.
      </p>
      <p>
        Step through this program. <code>main</code> calls <code>fan</code>, which calls <code>square</code> twice.
        Watch the return addresses pile up and come off again:
      </p>
      <CallStepper />
      <p>
        When <code>RTS</code> pulls an address, the bytes stay in memory. Only SP moves back up, and the next push will
        overwrite them. Everything at or below SP is free space.
      </p>

      <h2>Registers are shared</h2>
      <p>
        There's only one A, one X and one Y. If a subroutine uses X for its own loop, the caller's X is gone when it
        returns. So a subroutine needs a short contract in a comment: what it expects, and what it changes.
      </p>
      <CodeBlock>{`
; Draws a square. A = side length.
; Keeps A, changes X and Y.
`}</CodeBlock>
      <p>
        A caller that needs a value across the call has two options. It can keep the value in memory, where the
        subroutine won't touch it. A counter in zero page works well, because <code>DEC</code> counts it down and sets
        the Z flag directly:
      </p>
      <CodeBlock>{`
    ldx #8
    stx petals      ; the counter lives in memory
@loop:
    jsr square      ; changes X and Y, but not petals
    dec petals
    bne @loop
`}</CodeBlock>
      <p>
        Or the subroutine can save the registers it uses on the stack and restore them before it returns.{' '}
        <code>PHA</code> pushes A and <code>PLA</code> pulls it. X and Y go through A with <code>TXA</code> and{' '}
        <code>TAX</code>:
      </p>
      <CodeBlock>{`
square:
    pha             ; save A
    txa
    pha             ; save X
    ; ... use A and X freely ...
    pla
    tax             ; restore X
    pla             ; restore A
    rts
`}</CodeBlock>
      <p>
        Pull in the reverse order of pushing, and pull exactly as many bytes as you pushed. <code>RTS</code> takes
        whatever is on top of the stack as its return address, so one byte too many or too few sends the program
        somewhere random.
      </p>

      <h2>Saving the flags, and the stack pointer</h2>
      <p>
        The flags can go on the stack too. <code>PHP</code> (push processor status) pushes all flags as one byte, and{' '}
        <code>PLP</code> (pull processor status) puts them back. A subroutine that must not disturb the caller's carry,
        or that switches on decimal mode for a moment, can wrap its work in them:
      </p>
      <CodeBlock>{`
    php             ; save the flags
    sed             ; decimal mode, just for this
    ; ...
    plp             ; the flags as they were: decimal mode off again
`}</CodeBlock>
      <p>
        <code>PLA</code> right after a <code>PHP</code> gives you the flags as a byte in A, to look at or to store.
      </p>
      <p>
        <code>TSX</code> copies the stack pointer into X, and <code>TXS</code> copies X into the stack pointer. With{' '}
        <code>TSX</code>, a program can read the stack directly: after it, <code>$0101,x</code> is the byte pushed
        last. <code>TXS</code> is mostly used once, at the very start of a program, with <code>ldx #$FF</code> and{' '}
        <code>txs</code>, so the stack starts empty. It's also a way to throw away everything on the stack in one go,
        for example to leave many nested calls at once after an error.
      </p>

      <h2>Passing values in and out</h2>
      <p>
        Most subroutines take their inputs in registers: A, X and Y are the fastest way to hand over up to three bytes.
        More than that goes into agreed places in memory, often zero page. Results come back the same way. The carry
        flag is a popular way to return a yes or no, because the caller can test it right away with <code>BCS</code> or{' '}
        <code>BCC</code>.
      </p>

      <h2>RTS as a jump: jump tables</h2>
      <p>
        <code>RTS</code> doesn't know or check who put the return address on the stack. It pulls two bytes, low byte
        first, adds 1 and continues there. So a program can push an address itself and "return" to it. To be exact, it
        pushes the address <em>minus one</em>, because <code>JSR</code> pushes the address of its own last byte,
        and <code>RTS</code> adds the 1 back.
      </p>
      <p>
        This is handy for a <em>jump table</em>: a list of routine addresses, where a number picks the routine. No
        chain of <code>CMP</code> and branches, and a new command only needs a new table entry:
      </p>
      <CodeBlock>{`
; A = command number 0, 1, 2 …
dispatch:
    asl             ; two bytes per entry
    tax
    lda table+1,x   ; high byte first: RTS pulls the low byte first
    pha
    lda table,x
    pha
    rts             ; "returns" into the routine

table: .word forward-1, left-1, right-1
`}</CodeBlock>
      <p>
        Call it with <code>JSR dispatch</code>. The pushed address sits on top of the return address of that{' '}
        <code>JSR</code>, so when the chosen routine ends with its own <code>RTS</code>, it returns straight to
        whoever called <code>dispatch</code>. <code>JMP (vector)</code> can do the same job, but it needs the address
        copied into a vector first. The <code>RTS</code> trick works straight from the table, and the BASIC
        interpreters of many 6502 computers use it to run their commands.
      </p>

      <h2>A few more things</h2>
      <ul>
        <li>
          The stack is only 256 bytes. Each call takes two of them, so calls can nest up to 128 deep, fewer if you also
          push registers. Run past the bottom and SP wraps around and overwrites the oldest return addresses, without
          any warning.
        </li>
        <li>
          A <code>JSR</code> directly followed by <code>RTS</code> can become a <code>JMP</code>. The called
          subroutine's own <code>RTS</code> then returns straight to your caller. It saves a byte, some cycles and two
          bytes of stack.
        </li>
        <li>
          A <code>JSR</code> and its <code>RTS</code> together take 12 cycles. That's cheap, but in a tight inner loop
          it can still be worth writing the code out.
        </li>
      </ul>

      <h2>Summary</h2>
      <ul>
        <li>
          <code>JSR</code> pushes the return address and jumps, <code>RTS</code> pulls it and continues after the call.
        </li>
        <li>
          The stack lives at $0100–$01FF and grows downwards. SP points at the next free byte. The last address pushed
          is the first one pulled, so calls can nest.
        </li>
        <li>
          Subroutines share the registers with their caller. Write down which ones they change, and keep values that must
          survive a call in memory, or save them with <code>PHA</code>/<code>PLA</code>.
        </li>
        <li>Every push needs exactly one pull before the RTS.</li>
      </ul>
    </>
  )
}
