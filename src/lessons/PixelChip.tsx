import { PIXEL_SYMBOLS } from '../machine/pixel'
import { CodeBlock } from './CodeBlock'
import { lessonUrl } from './lessons'
import { ScreenMemoryWidget, SpriteWidget } from './PixelWidgets'

/** Code in this lesson highlights the Pixel Chip's register names. */
function Code({ children }: { children: string }) {
  return <CodeBlock symbols={PIXEL_SYMBOLS}>{children}</CodeBlock>
}

const KEYPAD_ROWS = [
  ['1', '1', '2', '2', '3', '3', '4', 'C'],
  ['Q', '4', 'W', '5', 'E', '6', 'R', 'D'],
  ['A', '7', 'S', '8', 'D', '9', 'F', 'E'],
  ['Z', 'A', 'X', '0', 'C', 'B', 'V', 'F'],
]

export function PixelChipLesson() {
  return (
    <>
      <p className="lead">
        The turtle draws lines, and a drawing only ever grows. Games need something else: small pictures that move,
        and a way to tell when two of them touch. The Pixel Chip does that. It has a screen of 64 × 32 pixels, each
        one either on or off, and draws little pictures called <em>sprites</em> onto it. Exercises that use it say so
        at the top of their description.
      </p>

      <h2>The screen is memory</h2>
      <p>
        The Turtle Chip keeps its drawing to itself. The Pixel Chip's screen is ordinary RAM: the 256 bytes from{' '}
        <code>$0200</code> to <code>$02FF</code>, called <code>SCREEN</code>. Each byte holds 8 pixels side by side.
        Bit 7 is the leftmost of them, bit 0 the rightmost, and a 1 bit is a lit pixel. 8 bytes make a row of 64
        pixels, and 32 rows make the screen: 32 × 8 = 256 bytes, exactly one page.
      </p>
      <p>So pixel (x, y) is in byte</p>
      <p>
        <code>SCREEN + y × 8 + x ÷ 8</code>
      </p>
      <p>
        where ÷ drops the remainder (13 ÷ 8 = 1). Within that byte, it's bit 7 − (x mod 8): the remainder counts
        pixels from the left. In code, three <code>LSR</code> divide by 8 and <code>AND #7</code> keeps the
        remainder. Click some pixels and watch the address and the bits:
      </p>
      <ScreenMemoryWidget />
      <p>
        Because the screen is memory, plain stores draw on it. This lights the top-left pixel, then the whole of row
        1, 8 pixels per store:
      </p>
      <Code>{`
    lda #%10000000  ; bit 7: the leftmost pixel of the byte
    sta SCREEN      ; row 0, pixels 0-7

    lda #$FF        ; all 8 pixels of a byte
    ldx #8
row:
    dex
    sta SCREEN+8,x  ; row 1 is bytes 8-15
    bne row
`}</Code>
      <p>
        Reading works too: <code>LDA SCREEN,X</code> tells you what's on the screen. To clear it, write anything to{' '}
        <code>CLS</code>, which sets all 256 bytes to 0 at once.
      </p>

      <h2>Sprites</h2>
      <p>
        Setting single bits is fiddly, and anything that doesn't start at a multiple of 8 pixels spreads over two
        bytes. So the chip does that work for you. A sprite is a picture 8 pixels wide, stored as one byte per row,
        top row first. To draw one, tell the chip where it goes and where its bytes are:
      </p>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Register</th>
            <th>Address</th>
            <th>Write</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><code>SPR_X</code>, <code>SPR_Y</code></td>
            <td>$D001, $D002</td>
            <td>where the sprite's top-left corner goes</td>
          </tr>
          <tr>
            <td><code>SPR_LO</code>, <code>SPR_HI</code></td>
            <td>$D003, $D004</td>
            <td>the address of its first byte, low byte first</td>
          </tr>
          <tr>
            <td><code>DRAW</code></td>
            <td>$D005</td>
            <td>the number of rows: draws the sprite</td>
          </tr>
          <tr>
            <td><code>CLS</code></td>
            <td>$D000</td>
            <td>anything: clears the screen</td>
          </tr>
        </tbody>
      </table>
      <Code>{`
    lda #28
    sta SPR_X
    lda #13
    sta SPR_Y
    lda #<ship      ; the address of the data: low byte
    sta SPR_LO
    lda #>ship      ; and high byte
    sta SPR_HI
    lda #5          ; 5 rows: draw!
    sta DRAW
    brk

ship:
    .byte %00011000
    .byte %00111100
    .byte %01111110
    .byte %11111111
    .byte %00100100
`}</Code>
      <p>
        Writing the sprite in binary makes the picture visible in the source. Here's a real Pixel Chip to try it on.
        Click the squares to change the sprite, set the position and press <b>DRAW</b>:
      </p>
      <SpriteWidget />
      <p>
        If the position runs past the right or bottom edge, the pixels that don't fit are cut off. A position of 64
        or more wraps around: x = 66 is the same as x = 2.
      </p>

      <h2>Drawing with XOR</h2>
      <p>
        Press <b>DRAW</b> twice without moving, and the sprite disappears. The chip doesn't copy the sprite onto the
        screen. It combines each sprite pixel with the screen pixel using <em>exclusive or</em> (XOR), the same
        operation as the <code>EOR</code> instruction:
      </p>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Screen</th>
            <th>Sprite</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>off</td>
            <td>0</td>
            <td>off: unchanged</td>
          </tr>
          <tr>
            <td>on</td>
            <td>0</td>
            <td>on: unchanged</td>
          </tr>
          <tr>
            <td>off</td>
            <td>1</td>
            <td>on</td>
          </tr>
          <tr>
            <td>on</td>
            <td>1</td>
            <td>off</td>
          </tr>
        </tbody>
      </table>
      <p>
        A 1 in the sprite flips the pixel, a 0 leaves it alone. Flipping twice gets you back to the start, so drawing
        the same sprite at the same place a second time erases it, and whatever was underneath comes back unharmed.
        That makes moving a sprite easy: draw it again where it is, change the position, and draw it at the new place.
      </p>
      <Code>{`
    jsr draw        ; erase the sprite where it is
    inc px          ; one pixel to the right
    jsr draw        ; and draw it there

draw:
    lda px
    sta SPR_X
    lda #1
    sta DRAW
    rts
`}</Code>
      <p>
        The price: where two sprites overlap, their pixels cancel out and leave a hole. Most games accept that, and
        some even use it, as you'll see next.
      </p>

      <h2>Collisions</h2>
      <p>
        After every <code>DRAW</code>, <code>COLLIDE</code> ($D006) tells you whether the sprite hit something. It
        reads 1 if drawing turned at least one lit pixel off, which happens exactly when a 1 in the sprite met a lit
        pixel on the screen. Try it above: draw the ship, move it a little, and draw it again.
      </p>
      <p>
        This is how a game notices that a falling block lands on the paddle. Check <code>COLLIDE</code> right after
        drawing the sprite at its new place:
      </p>
      <Code>{`
    jsr draw_block  ; erase the block
    inc by          ; one row lower
    jsr draw_block  ; draw it there
    lda COLLIDE     ; did it land on something?
    bne caught
`}</Code>
      <p>
        Don't check it after erasing: erasing turns the sprite's own pixels off, so <code>COLLIDE</code> is always 1
        then.
      </p>

      <h2>The font</h2>
      <p>
        Games show scores. The chip has pictures of the 16 hex digits, 4 pixels wide and 5 rows high, in RAM at{' '}
        <code>FONT_DATA</code> ($0300). Writing a digit to <code>FONT</code> ($D007) sets <code>SPR_LO</code> and{' '}
        <code>SPR_HI</code> to its picture; then draw 5 rows as usual. The widget above has a digit picker to try it.
      </p>
      <p>
        A player expects a score in decimal: ten points should read 10, not 0A. So keep the score in{' '}
        <em>BCD</em> (binary-coded decimal), as the <a href={lessonUrl('division')}>Division</a> lesson shows: each
        half of the byte holds one decimal digit, 0 to 9. The score 47 is stored as <code>$47</code>, and{' '}
        <code>SED</code> makes <code>ADC</code> count in decimal, so <code>$09</code> + 1 gives <code>$10</code>.
        One byte holds scores from 00 to 99.
      </p>
      <p>
        That makes drawing easy. <code>FONT</code> draws one digit, and each half of the byte is one digit already:
        the high 4 bits are the left digit and the low 4 bits the right one. Take the score 47:
      </p>
      <table className="calc-table">
        <thead>
          <tr>
            <th></th>
            <th>high 4 bits</th>
            <th>low 4 bits</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>$47</code> in binary
            </td>
            <td>
              <code>0100</code>
            </td>
            <td>
              <code>0111</code>
            </td>
          </tr>
          <tr>
            <td>digit</td>
            <td>4</td>
            <td>7</td>
          </tr>
        </tbody>
      </table>
      <p>
        To draw a digit, it has to be on its own in the low 4 bits of A, with the other bits 0: the number of the
        digit that <code>FONT</code> expects. The two digits need different tricks to get there.
      </p>
      <p>
        <b>The high digit: shift it down.</b> <code>LSR</code> moves every bit one place to the right. Bit 0 falls
        out into the carry and a 0 comes in at bit 7. After four shifts, the high 4 bits have moved into the low 4
        places, the old low digit has fallen out, and the top is filled with zeros:
      </p>
      <table className="calc-table">
        <thead>
          <tr>
            <th></th>
            <th>A</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>lda score</code>
            </td>
            <td>
              <code>0100 0111</code> = $47
            </td>
          </tr>
          <tr>
            <td>
              <code>lsr</code>
            </td>
            <td>
              <code>0010 0011</code>
            </td>
          </tr>
          <tr>
            <td>
              <code>lsr</code>
            </td>
            <td>
              <code>0001 0001</code>
            </td>
          </tr>
          <tr>
            <td>
              <code>lsr</code>
            </td>
            <td>
              <code>0000 1000</code>
            </td>
          </tr>
          <tr>
            <td>
              <code>lsr</code>
            </td>
            <td>
              <code>0000 0100</code> = 4, the left digit
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        <b>The low digit: mask the high one away.</b> It's already in the right place; only the high digit is in
        the way. <code>AND #$0F</code> keeps the bits where <code>$0F</code> = <code>0000 1111</code> has a 1 and
        clears the rest (see{' '}
        <a href={lessonUrl('bits-and-masks')}>Bits and masks</a>):
      </p>
      <table className="calc-table">
        <tbody>
          <tr>
            <td></td>
            <td>
              <code>0100 0111</code>
            </td>
            <td>$47</td>
          </tr>
          <tr>
            <td>AND</td>
            <td>
              <code>0000 1111</code>
            </td>
            <td>$0F</td>
          </tr>
          <tr>
            <td>=</td>
            <td>
              <code>0000 0111</code>
            </td>
            <td>7, the right digit</td>
          </tr>
        </tbody>
      </table>
      <p>Drawing the high digit then looks like this:</p>
      <Code>{`
    lda #2
    sta SPR_X       ; where the digit goes
    lda #2
    sta SPR_Y
    lda score
    lsr
    lsr
    lsr
    lsr             ; the left digit, now 0-9
    sta FONT        ; point the sprite at its picture
    lda #5          ; the font is 5 rows high
    sta DRAW
`}</Code>
      <p>
        The low digit works the same way with <code>AND #$0F</code> in place of the shifts, and a different{' '}
        <code>SPR_X</code>. The digits are 4 pixels wide (they sit in the left half of each 8-pixel sprite byte), so
        put the second one 5 pixels further right: 4 for the digit and 1 for a gap. <code>DRAW</code> leaves{' '}
        <code>SPR_X</code> and <code>SPR_Y</code> as they were, so <code>SPR_Y</code> only needs setting once, but
        each digit needs its own write to <code>FONT</code>.
      </p>
      <p>
        The font has the hex digits A to F as well, so the same code shows any byte in hex. That's handy for
        showing an address or a value while you debug. A BCD score simply never asks for them.
      </p>

      <h2>Changing the score</h2>
      <p>
        Digits are drawn with XOR like every sprite, so drawing a new score over the old one would mix their pixels
        into a mess. Erase first: drawing the <em>old</em> score a second time flips exactly its pixels back off.
        Then add, and draw the new score. The order matters. Once you've added, the old digits are gone from memory
        and you can no longer erase them.
      </p>
      <Code>{`
    jsr draw_score  ; draw the old score again: erases it
    sed             ; decimal mode: the score is BCD
    lda score
    clc
    adc #1          ; one more point (INC ignores decimal mode)
    sta score
    cld
    jsr draw_score  ; draw the new score
`}</Code>
      <p>
        Here <code>draw_score</code> is a subroutine that draws both digits. Keep the score away from other sprites:
        where they overlap, XOR cancels pixels out of both.
      </p>

      <h2>The keypad</h2>
      <p>
        The chip has a keypad of 16 keys, 0 to F. On your keyboard, it's the block of 4 × 4 keys on the left. The
        arrow keys also press 2, 4, 6 and 8, and space presses 5, the keys games use for directions and fire:
      </p>
      <table className="calc-table keypad-table">
        <thead>
          <tr>
            <th colSpan={8}>keyboard → keypad key</th>
          </tr>
        </thead>
        <tbody>
          {KEYPAD_ROWS.map((row, i) => (
            <tr key={i}>
              {row.map((label, j) =>
                j % 2 === 0 ? (
                  <td key={j}>
                    <kbd>{label}</kbd>
                  </td>
                ) : (
                  <td key={j}>
                    <b>{label}</b>
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <p>Two ways to read it:</p>
      <ul>
        <li>
          <code>KEYS_LO</code> ($D008) and <code>KEYS_HI</code> ($D009) show which keys are held <em>right now</em>:
          bit n of <code>KEYS_LO</code> is key n, bit n of <code>KEYS_HI</code> is key 8 + n. Use them for things
          that go on while a key is down, like moving.
        </li>
        <li>
          <code>KEY</code> ($D010) holds the last key <em>pressed</em>, as $80 + the key, until you read it. Reading
          clears it to 0. Use it for things that happen once per press, like "press space to start".
        </li>
      </ul>
      <Code>{`
    lda KEYS_LO
    and #%00010000  ; bit 4: is key 4 (left) held?
    beq not_left
    ; ... move left ...
not_left:
`}</Code>

      <h2>Frames and timers</h2>
      <p>
        A game repeats the same steps 60 times a second: wait for the next frame, read the keys, move things, draw
        them and check for collisions. Waiting for <code>FRAME</code> to change keeps the speed the same however long
        the rest takes, as long as it takes less than a frame:
      </p>
      <Code>{`
loop:
    lda FRAME       ; wait for the next frame
@wait:
    cmp FRAME
    beq @wait

    ; read the keys, move, draw, check
    jmp loop
`}</Code>
      <p>
        Some things should happen less often than every frame, such as a block that falls one row every few frames.
        <code> DELAY</code> ($D00A) counts down by one every frame until it reaches 0. Write the number of frames to
        wait, and do the step only when it's back at 0:
      </p>
      <Code>{`
    lda DELAY       ; not yet?
    bne later
    lda speed       ; wait this many frames for the next step
    sta DELAY
    ; ... let the block fall one row ...
later:
`}</Code>
      <p>
        A smaller <code>speed</code> makes the block fall faster. When <code>DELAY</code> reaches 0 it also flags{' '}
        <code>IRQ_TIMER</code>, so it can drive an interrupt handler, just like the Turtle Chip's events in the{' '}
        <a href={lessonUrl('interrupts')}>Interrupts</a> lesson.
      </p>
      <p>
        <code>SOUND</code> ($D00B) counts down the same way, and the speaker beeps as long as it's above 0.{' '}
        <code>LDA #4</code>, <code>STA SOUND</code> makes a short beep.
      </p>

      <h2>States: one routine for each situation</h2>
      <p>
        A game character behaves differently depending on what it's doing. Standing, it walks when you press ←.
        In the middle of a jump, it doesn't. Writing that with flags like <code>jumping</code> and{' '}
        <code>falling</code> soon gets messy: every part of the code has to check them all, and nothing stops two
        of them from being set at once.
      </p>
      <p>
        A <em>state machine</em> is a tidier way. The character is always in exactly one <em>state</em>, stored
        as a number, and each state has its own routine. Every frame, the game runs the routine for the current
        state. That routine does one frame of work and decides whether to switch to another state, by storing a
        new number:
      </p>
      <Code>{`
STAND = 0
RISE  = 1
FALL  = 2

rise:
    jsr draw        ; erase
    dec py          ; one pixel up
    jsr draw
    lda py
    cmp #TOP        ; at the top?
    bne @done
    lda #FALL       ; then fall from the next frame on
    sta state
@done:
    rts
`}</Code>
      <p>
        To pick the routine, use the jump table from the{' '}
        <a href={lessonUrl('subroutines')}>Subroutines</a> lesson. Double the state, because each entry is two bytes,
        then push the address and <code>RTS</code> into it:
      </p>
      <Code>{`
run_state:
    lda state
    asl             ; 2 bytes per entry
    tax
    lda states+1,x  ; high byte first
    pha
    lda states,x
    pha
    rts             ; "returns" into the routine

states: .word stand-1, rise-1, fall-1
`}</Code>
      <p>
        A new state only needs a new routine and a new table entry. No chain of <code>CMP</code> and branches gets
        longer, and every state is reached in the same number of cycles.
      </p>
      <p>
        The same idea works for a whole game (title screen, playing, game over) and for many objects at once. Keep
        the objects in tables with one byte per object, such as <code>obj_state</code>, <code>obj_x</code> and{' '}
        <code>obj_y</code>, and loop over them with X. Then each object is its own small state machine, and a free
        slot is just one more state whose routine does nothing. There's one catch: the routines need X to stay the
        object's number. So use Y for the table:
      </p>
      <Code>{`
run_obj:
    lda obj_state,x
    asl
    tay             ; Y for the table: X stays the object's number
    lda handlers+1,y
    pha
    lda handlers,y
    pha
    rts
`}</Code>

      <h2>Checking programs that never stop</h2>
      <p>
        A game loops forever, so the check can't wait for <code>BRK</code>. For these exercises, it runs your program
        for a fixed number of frames, presses and releases keys at set frames, and then compares the screen with the
        reference solution's, pixel by pixel. The exercise tells you which keys it presses and when. The screen must
        match exactly, so move by exactly as many pixels per frame as the exercise asks.
      </p>

      <h2>On real machines</h2>
      <p>
        The Pixel Chip is modelled on CHIP-8, a small programming language Joseph Weisbecker created in 1977 for the
        RCA COSMAC VIP, a hobby computer. CHIP-8 programs drew sprites with XOR on a 64 × 32 screen, got a collision
        flag back, read a hex keypad of 16 keys, and had a delay timer and a sound timer counting down 60 times a
        second. Small and simple as it was, people wrote many games for it, and still do. The difference here: your
        program is real 6502 code that talks to registers, not CHIP-8's own instructions.
      </p>
      <p>
        Many home computers kept their screen in memory too, often with a byte for 8 pixels, though usually in a
        more complicated order than here. The Commodore 64's video chip also had hardware sprites, and registers that
        reported when two of them touched.
      </p>

      <h2>Summary</h2>
      <ul>
        <li>
          The screen is the page at <code>SCREEN</code> ($0200): 8 bytes per row, bit 7 leftmost. Pixel (x, y) is in
          byte <code>SCREEN</code> + y × 8 + x ÷ 8.
        </li>
        <li>
          A sprite is 8 pixels wide, a byte per row. Set <code>SPR_X</code>, <code>SPR_Y</code>,{' '}
          <code>SPR_LO</code> and <code>SPR_HI</code>, then write the number of rows to <code>DRAW</code>.
        </li>
        <li>
          Drawing uses XOR: drawing a sprite twice erases it. To move it, erase, change the position, draw.
        </li>
        <li>
          <code>COLLIDE</code> is 1 if the last <code>DRAW</code> turned a pixel off: the sprite hit something.
        </li>
        <li>
          <code>FONT</code> points the sprite at a hex digit, 5 rows high. Keep scores in BCD so they show in decimal;
          four <code>LSR</code> give the left digit, <code>AND #$0F</code> the right one.
        </li>
        <li>
          <code>KEYS_LO</code>/<code>KEYS_HI</code> show the keys held; <code>KEY</code> the last key pressed.
        </li>
        <li>
          Wait for <code>FRAME</code> to pace a game. <code>DELAY</code> counts down frames, <code>SOUND</code> beeps
          while it counts.
        </li>
        <li>
          A state machine gives each situation its own routine. Store the state as a number, and pick the routine
          with a jump table: <code>ASL</code>, push the address, <code>RTS</code>.
        </li>
      </ul>
    </>
  )
}
