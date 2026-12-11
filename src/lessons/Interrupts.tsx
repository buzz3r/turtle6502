import { CodeBlock } from './CodeBlock'
import { IrqWidget } from './IrqWidget'

export function Interrupts() {
  return (
    <>
      <p className="lead">
        Imagine waiting for a parcel by opening the front door every minute to check. That's how the programs so far
        wait for a new frame or a key: they read <code>FRAME</code> or <code>KEY</code> in a loop, again and again. An
        interrupt is the doorbell. The program gets on with its work, and when something happens, the hardware stops it
        for a moment and calls a routine of your choice: the <em>interrupt handler</em>.
      </p>

      <h2>What the CPU does</h2>
      <p>
        The 6502 has an input pin called IRQ (interrupt request). When a chip pulls it, the CPU finishes the
        instruction it's working on, and then:
      </p>
      <ol>
        <li>pushes the return address (high byte, then low byte) and the status register P onto the stack,</li>
        <li>sets the I flag, so the handler isn't interrupted by the same request,</li>
        <li>
          reads the two bytes at <code>$FFFE</code> and <code>$FFFF</code>, the <em>IRQ vector</em>, and jumps to
          the address they hold.
        </li>
      </ol>
      <p>
        That's a <code>JSR</code> that nobody wrote, through a vector, like <code>JMP (vector)</code>. The handler
        ends with <code>RTI</code> (return from interrupt). It pulls P and the return address from the stack, and the
        main program carries on exactly where it was, as if nothing had happened. Because P is restored too, even the
        flags are back as they were. Each interrupt takes 7 cycles to enter and 6 to leave with <code>RTI</code>.
      </p>
      <p>
        The I flag decides whether the CPU listens. <code>SEI</code> sets it: interrupt requests wait.{' '}
        <code>CLI</code> clears it: requests are taken. When a program starts, the I flag is set, so nothing can
        interrupt it before it's ready.
      </p>

      <h2>The Turtle Chip's events</h2>
      <p>The Turtle Chip can raise an interrupt for four events. Each one has a bit:</p>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Event</th>
            <th>Bit</th>
            <th>Happens when</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><code>IRQ_FRAME</code></td>
            <td>0 ($01)</td>
            <td>a new frame starts, 60 times a second</td>
          </tr>
          <tr>
            <td><code>IRQ_KEY</code></td>
            <td>1 ($02)</td>
            <td>a key is pressed</td>
          </tr>
          <tr>
            <td><code>IRQ_EDGE</code></td>
            <td>2 ($04)</td>
            <td>the turtle runs into the edge of the screen</td>
          </tr>
          <tr>
            <td><code>IRQ_TIMER</code></td>
            <td>3 ($08)</td>
            <td><code>TIMER</code> counts down to 0</td>
          </tr>
        </tbody>
      </table>
      <p>Two registers control them:</p>
      <ul>
        <li>
          <code>IRQ_FLAGS</code> ($D014) remembers which events have happened. The chip sets a bit when its event
          happens, and the bit stays set until the program clears it. To clear a flag, write a <em>1</em> to it:
          writing <code>IRQ_FRAME</code> clears the frame flag and leaves the others alone. This is called{' '}
          <em>acknowledging</em> the event. Bit 7 is set while an enabled event is flagged.
        </li>
        <li>
          <code>IRQ_ENABLE</code> ($D013) says which events may interrupt. Events that aren't enabled are still
          flagged, so a program can check for them in <code>IRQ_FLAGS</code>, but they don't pull the IRQ line.
        </li>
      </ul>
      <p>
        The chip pulls the IRQ line as long as an enabled event is flagged. Try it: make events happen, enable them
        and acknowledge them.
      </p>
      <IrqWidget />
      <p>
        Notice what happens if a flag stays set: the line stays active. That's why every handler must acknowledge its
        event. If it doesn't, the CPU takes the interrupt again straight after <code>RTI</code>, and again, and the
        main program never runs another instruction. The exercise check notices this and tells you.
      </p>

      <h2>Setting up</h2>
      <p>
        In this playground, memory at <code>$FFFE</code> is ordinary RAM, and it starts empty. The program stores the
        address of its handler there, then enables the events it wants, and finally allows interrupts:
      </p>
      <CodeBlock>{`
    sei             ; no interrupts while we set up
    lda #<handler   ; the handler's address, low byte first
    sta IRQ_VECTOR  ; IRQ_VECTOR = $FFFE
    lda #>handler
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME  ; interrupt on every frame
    sta IRQ_ENABLE
    cli             ; go
`}</CodeBlock>
      <p>
        <code>SEI</code> at the start matters on a machine where interrupts may already be on. Changing a vector takes
        two stores, and an interrupt between them would jump to an address that is half old, half new. If an
        interrupt arrives while the vector is still empty, the playground stops the program and tells you.
      </p>

      <h2>Writing a handler</h2>
      <p>
        An interrupt can arrive between <em>any</em> two instructions of the main program. The main program has no
        idea it happened, so the handler must leave everything as it found it. P and the return address are saved by
        the CPU. The registers A, X and Y are not: the handler saves the ones it uses on the stack and restores them
        before <code>RTI</code>.
      </p>
      <CodeBlock>{`
handler:
    pha             ; save A
    txa             ; save X (6502 can only push A)
    pha

    inc frames      ; the actual work
    ldx frames
    stx COLOR

    lda #IRQ_FRAME  ; acknowledge: write a 1 to the flag
    sta IRQ_FLAGS
    pla             ; restore X and A, in reverse order
    tax
    pla
    rti
`}</CodeBlock>
      <p>
        A handler that forgets to save a register works most of the time. It fails only when the interrupt arrives
        while the main program needs that register, and that may be rare. These bugs are hard to find, so save
        every register the handler changes, every time.
      </p>
      <p>
        Keep handlers short. While one runs, the I flag is set and other interrupts wait. A handler that takes longer
        than a frame misses frames.
      </p>

      <h2>Talking to the main program</h2>
      <p>
        The handler and the main program share memory. A common pattern: the handler counts, and the main program
        reads the count. Here, the main program has nothing to do but wait until 64 frames have passed:
      </p>
      <CodeBlock>{`
frames = $10        ; the handler adds 1 every frame

wait:
    lda frames
    cmp #64
    bne wait
    sei             ; stop interrupts, then stop
    brk
`}</CodeBlock>
      <p>
        That still looks like checking the front door, but the waiting is now in one place. The work happens on time
        in the handler, whatever the main program is doing. In a real program, the main loop would be busy with
        something else, such as reading the keyboard or doing a calculation, and the handler would still run 60 times
        a second.
      </p>

      <h2>The timer</h2>
      <p>
        <code>TIMER</code> ($D015) counts down by one every frame. When it reaches 0, it flags{' '}
        <code>IRQ_TIMER</code> and stops. Write 15 to it, and the timer event comes a quarter of a second later. For a
        steady beat, the handler starts the timer again each time:
      </p>
      <CodeBlock>{`
    lda #15         ; next tick in 15 frames
    sta TIMER
    lda #IRQ_TIMER
    sta IRQ_FLAGS
`}</CodeBlock>
      <p>Writing 0 stops the timer. Reading it tells you how many frames are left.</p>

      <h2>Several events, one handler</h2>
      <p>
        There's only one IRQ vector, so every enabled event calls the same handler. The handler reads{' '}
        <code>IRQ_FLAGS</code> to find out what happened, and tests each bit with <code>AND</code>:
      </p>
      <CodeBlock>{`
handler:
    pha
    lda IRQ_FLAGS
    and #IRQ_EDGE   ; did the turtle hit the edge?
    beq @frame
    lda #128        ; turn around
    sta TURN
    lda #IRQ_EDGE   ; acknowledge this event only
    sta IRQ_FLAGS
@frame:
    lda IRQ_FLAGS
    and #IRQ_FRAME  ; a new frame?
    beq @done
    lda #4
    sta FORWARD
    lda #IRQ_FRAME
    sta IRQ_FLAGS
@done:
    pla
    rti
`}</CodeBlock>
      <p>
        Two events can be flagged at the same time, so check them all, and acknowledge each one only after you've
        handled it. An event that happens while the handler runs, such as the edge event caused by its own{' '}
        <code>FORWARD</code>, isn't lost: its flag stays set, and the CPU calls the handler again right after{' '}
        <code>RTI</code>.
      </p>

      <h2>Chaining handlers</h2>
      <p>
        What if a handler is already installed, perhaps by the operating system, and your program wants to do
        something on each interrupt too? Replacing the vector would switch the old handler off. Instead, put yours in
        front of it: remember the old address, install yours, and when yours is done, jump on to the old one through
        the remembered address.
      </p>
      <CodeBlock>{`
old_vector = $12    ; two bytes

    sei
    lda IRQ_VECTOR  ; remember where the interrupt went so far
    sta old_vector
    lda IRQ_VECTOR+1
    sta old_vector+1
    lda #<my_handler ; and send it to us first
    sta IRQ_VECTOR
    lda #>my_handler
    sta IRQ_VECTOR+1
    cli

my_handler:
    pha
    ; ... your work ...
    pla             ; registers as they were on entry,
    jmp (old_vector) ; then on to the old handler, which ends with RTI
`}</CodeBlock>
      <p>
        The old handler runs as if the CPU had called it directly. It acknowledges the event and returns with{' '}
        <code>RTI</code>, so your handler doesn't. Several programs can hook in this way, each one passing the
        interrupt on to the one before it.
      </p>

      <h2>The interrupt nobody can stop</h2>
      <p>
        The 6502 has a second interrupt input, NMI (non-maskable interrupt). It works like IRQ, but it uses the vector
        at <code>$FFFA</code> (<code>NMI_VECTOR</code>), and the I flag can't hold it back. It's meant for things
        that can't wait. In this playground, the <kbd>Esc</kbd> key raises an NMI. Like the RESTORE key on the
        Commodore 64, it can rescue a program that has interrupts turned off, if the program has set up an NMI
        handler.
      </p>
      <p>
        There are no flags to acknowledge for the NMI: it's raised once per key press. An NMI handler ends with{' '}
        <code>RTI</code> like any other, or it can decide the program is done and stop it.
      </p>

      <h2>Watching it in the editor</h2>
      <p>
        Step through an interrupt program, and the current line turns violet when the CPU enters the handler. The
        line numbers show IRQ or NMI. In the side menu, below the Turtle Chip's registers, four lights show which
        events are flagged (dimmed when they aren't enabled), and a line tells you what the IRQ line is doing.
      </p>

      <h2>On real machines</h2>
      <p>
        The Turtle Chip's registers copy a real design: the video chip of the Commodore 64. It too flags events in
        one register and enables them in another, and a program acknowledges an event by writing a 1 to its flag. On
        real machines, <code>$FFFE</code> is in ROM, so the operating system's handler always runs first, and it
        jumps through a vector in RAM that programs can change. On the C64, that's the two bytes at $0314.
      </p>
      <p>
        One difference: on a real 6502, <code>BRK</code> also goes through the IRQ vector, with the B flag set so the
        handler can tell the two apart. In this playground, <code>BRK</code> stops the program, so it can mean "I'm
        done".
      </p>

      <h2>Summary</h2>
      <ul>
        <li>
          An interrupt calls a handler between two instructions. The CPU saves the return address and P, sets the I
          flag and jumps through the vector at <code>$FFFE</code>. <code>RTI</code> returns.
        </li>
        <li>
          Set up with <code>SEI</code>, store the vector, enable events in <code>IRQ_ENABLE</code>, then{' '}
          <code>CLI</code>.
        </li>
        <li>
          A handler saves the registers it uses, acknowledges its event by writing a 1 to its flag in{' '}
          <code>IRQ_FLAGS</code>, restores the registers and ends with <code>RTI</code>.
        </li>
        <li>
          <code>TIMER</code> counts down frames once. Start it again in the handler for a steady beat.
        </li>
        <li>
          One handler serves all events: test each flag in <code>IRQ_FLAGS</code> with <code>AND</code>.
        </li>
        <li>
          To hook into an installed handler, save the old vector, install yours, and end yours with{' '}
          <code>JMP (old_vector)</code>.
        </li>
        <li>
          The NMI (<kbd>Esc</kbd> here) goes through <code>$FFFA</code> and can't be held back with <code>SEI</code>.
        </li>
      </ul>
    </>
  )
}
