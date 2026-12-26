import { PIXEL_SYMBOLS } from '../machine/pixel'
import { CodeBlock } from './CodeBlock'
import { JumpWidget } from './JumpWidget'
import { lessonUrl } from './lessons'

function Code({ children }: { children: string }) {
  return <CodeBlock symbols={PIXEL_SYMBOLS}>{children}</CodeBlock>
}

export function FixedPoint() {
  return (
    <>
      <p className="lead">
        Move a sprite by whole pixels and it can go 1, 2 or 3 pixels per frame: 60, 120 or 180 pixels per second, and
        nothing in between. Gravity is worse: a falling hero should be a little faster in every frame, not a whole
        pixel per frame faster. The game we took apart solves both with <em>fixed point</em> numbers: pixels with a
        byte of fractions behind them.
      </p>

      <h2>Fractions of a pixel</h2>
      <p>
        Give the position a second byte that counts 256ths of a pixel. The two bytes together are one 16-bit number
        whose high byte is whole pixels and whose low byte is the fraction. This is called <em>8.8 fixed point</em>:
        8 bits before the point, 8 after it. The speed gets the same format:
      </p>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Speed</th>
            <th>Pixels</th>
            <th>Fraction</th>
            <th>As 16 bits</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>1 pixel per frame</td>
            <td>$01</td>
            <td>$00</td>
            <td>$0100</td>
          </tr>
          <tr>
            <td>1.5 pixels</td>
            <td>$01</td>
            <td>$80 (128/256)</td>
            <td>$0180</td>
          </tr>
          <tr>
            <td>a quarter pixel</td>
            <td>$00</td>
            <td>$40 (64/256)</td>
            <td>$0040</td>
          </tr>
          <tr>
            <td>1/16 pixel</td>
            <td>$00</td>
            <td>$10 (16/256)</td>
            <td>$0010</td>
          </tr>
        </tbody>
      </table>
      <p>
        Moving is a 16-bit addition, exactly as in the{' '}
        <a href={lessonUrl('add-subtract')}>Adding and subtracting</a> lesson: the fractions first, and their carry goes
        into the pixels.
      </p>
      <Code>{`
    clc             ; position += speed
    lda px_frac
    adc v_frac
    sta px_frac
    lda px          ; whole pixels, with the carry
    adc v
    sta px
`}</Code>
      <p>
        Only <code>px</code> goes to <code>SPR_X</code>. The fraction is never drawn, but it remembers how far the
        sprite is on its way to the next pixel. At a quarter pixel per frame, the fraction goes $40, $80, $C0, and
        the fourth addition carries: the sprite moves one pixel every 4 frames, exactly 15 pixels per second. At 1.5
        pixels, it moves 1, 2, 1, 2 … pixels, 90 per second.
      </p>

      <h2>Gravity</h2>
      <p>
        Gravity makes things fall faster and faster, so it changes the speed, not the position. Every frame the game
        adds a small fixed amount to the speed, and then the speed to the position. Two 16-bit additions:
      </p>
      <Code>{`
GRAVITY = $10       ; 1/16 pixel per frame, every frame

    clc             ; speed += gravity
    lda v_frac
    adc #GRAVITY
    sta v_frac
    lda v
    adc #0          ; just the carry
    sta v
`}</Code>
      <p>
        After 16 frames, the speed has grown to a whole pixel per frame, after 32 frames to two. The position grows
        faster and faster: drawn over time, it's a curve.
      </p>
      <p>
        Real falling has a limit too: air resistance. More important for a game, a hero who falls faster than 8 or 16
        pixels per frame can jump right through a floor between two frames. So the game stops the speed at a top
        speed, 4 pixels per frame for its hero:
      </p>
      <Code>{`
MAX = 4

    lda v
    cmp #MAX        ; reached the top speed?
    bcc @ok
    lda #MAX        ; then exactly MAX.00
    sta v
    lda #0
    sta v_frac
@ok:
`}</Code>

      <h2>Up is negative</h2>
      <p>
        On the screen, y grows downwards, so a jump needs a negative speed. In two's complement, from the{' '}
        <a href={lessonUrl('signed-numbers')}>Signed numbers</a> lesson, −1 pixel per frame is $FF00, and −1.25 is
        $FEC0: $FF00 − $0040. The addition doesn't change at all. Adding $FEC0 to a 16-bit position and dropping the
        carry out of the top is the same as subtracting $0140.
      </p>
      <p>
        Gravity keeps adding to the negative speed, which gets closer to 0: the jump slows down, stops at the top, and
        turns into a fall once the speed is positive. One routine does the jump and the fall.
      </p>
      <p>
        In the game, a level is much taller and wider than 256 pixels, so positions have a third byte in front. Adding
        a 16-bit speed to a 24-bit position needs a third byte for the speed too: $00 if the speed is positive, $FF if
        it's negative. That's called <em>sign extension</em>. The game builds that byte in a register:
      </p>
      <Code>{`
    ldy #0          ; the speed's third byte
    lda v
    bpl @add        ; positive: $00
    dey             ; negative: $FF
@add:
    clc
    lda y_frac
    adc v_frac
    sta y_frac
    lda y_lo
    adc v
    sta y_lo
    tya             ; the third byte: $00 or $FF, with the carry
    adc y_hi
    sta y_hi
`}</Code>

      <h2>Hold to jump higher</h2>
      <p>
        In many platform games a short tap gives a little hop, and holding the button gives a big jump. You might
        expect the game to keep pushing the hero up while the button is held. It doesn't: the jump always starts at
        the same speed. What changes is gravity:
      </p>
      <ul>
        <li>While the hero is rising and the button is held, gravity is weak.</li>
        <li>When the button is released, or the hero starts to fall, gravity is strong, about 3½ times stronger.</li>
      </ul>
      <p>
        Release early, and strong gravity stops the rise quickly. Hold, and the hero floats up much further. Try it:
      </p>
      <JumpWidget />
      <p>
        The game picks the numbers from small tables, by how fast the hero is running. Standing or walking slowly, a
        jump starts at −4 pixels per frame, with gravity $20/256 while held and $70/256 otherwise. Running fast, it
        starts at −5, with $28 and $90. Running jumps go higher and further. In water, different rows of the same tables make
        the hero rise slowly and sink gently.
      </p>
      <p>
        The widget simplifies one thing: it has no top speed. With the game's numbers, the fall reaches 4 pixels per
        frame towards the end and the game stops it there.
      </p>

      <h2>On real machines</h2>
      <p>
        The game keeps its moving objects in tables, one byte per object, with the hero as object 0. For the vertical
        motion alone, each object has five bytes: the position as screen, pixel and fraction, and the speed as
        pixels and fraction. One routine applies gravity to any object: it takes the object's number in X, the
        gravity and the top speed in zero page, and adds with <code>ADC table,X</code>. The hero and other objects
        fall through the same code.
      </p>
      <p>
        Fixed point isn't only for games. Before computers had fast floating point, almost every program that needed
        fractions, from music synthesizers to 3D graphics, used it. It's still common on small microcontrollers today.
      </p>

      <h2>Summary</h2>
      <ul>
        <li>
          8.8 fixed point: a byte of whole pixels and a byte of 256ths. Only the whole pixels are drawn; the fraction
          adds up until it carries.
        </li>
        <li>Moving is a 16-bit addition of the speed to the position.</li>
        <li>Gravity is a 16-bit addition to the speed, every frame. A top speed keeps falls from getting too fast.</li>
        <li>
          Negative speeds go up and need no special code. Adding them to wider positions needs sign extension: $00 or
          $FF.
        </li>
        <li>Variable jump height: the same start speed, with weak gravity while the button is held on the way up.</li>
      </ul>
    </>
  )
}
