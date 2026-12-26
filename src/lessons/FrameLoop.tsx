import { PIXEL_SYMBOLS } from '../machine/pixel'
import { CodeBlock } from './CodeBlock'
import { lessonUrl } from './lessons'

function Code({ children }: { children: string }) {
  return <CodeBlock symbols={PIXEL_SYMBOLS}>{children}</CodeBlock>
}

export function FrameLoop() {
  return (
    <>
      <p className="lead">
        How does a real game do it? To find out, we took apart a well-known platform game from 1985 for the Nintendo
        Entertainment System (NES), which has a 6502 inside, instruction by instruction. The lessons in this group
        explain what we found: how the game runs its frames, moves its hero with fractions of a pixel, and notices when
        things touch. All the code here is our own, written for the Pixel Chip, but the ideas are the ones the game
        uses.
      </p>

      <h2>One frame at a time</h2>
      <p>
        A game is a loop that runs once per frame, 60 times a second. Each time round, it reads the controls, moves
        everything a little, checks what touches what, and updates the picture. The{' '}
        <a href={lessonUrl('pixel-chip')}>Pixel Chip</a> lesson's games wait for <code>FRAME</code> to change and then
        do one pass of that.
      </p>
      <p>
        Everything in one pass must fit into one frame: 16,667 cycles on the Pixel Chip, which runs at 1 MHz. The NES
        runs a little faster, at 1.79 MHz, and has about 29,780 cycles per frame. That sounds like a lot, but a
        platform game has to fit the hero, the enemies, the scrolling level and the music into it.
      </p>

      <h2>The whole game in an interrupt</h2>
      <p>
        The first surprise in the game's code: the main program does almost nothing. After switching everything on, it
        ends in a single instruction that jumps to itself, forever. The game runs in the interrupt handler.
      </p>
      <p>
        The NES's picture chip raises an NMI at the start of every frame, and the handler does the whole frame's work,
        then returns to the endless jump. On the Pixel Chip, the frame interrupt <code>IRQ_FRAME</code> from the{' '}
        <a href={lessonUrl('interrupts')}>Interrupts</a> lesson does the same job:
      </p>
      <Code>{`
    sei
    lda #<frame
    sta IRQ_VECTOR
    lda #>frame
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME
    sta IRQ_ENABLE
    cli
idle:
    jmp idle        ; and that's the main program

frame:
    ; read the keys, move, draw: one frame of the game
    lda #IRQ_FRAME  ; acknowledge
    sta IRQ_FLAGS
    rti
`}</Code>
      <p>Why go to the trouble?</p>
      <ul>
        <li>
          The frame starts on time, to the cycle. A loop that polls <code>FRAME</code> only notices the new frame when
          it next looks.
        </li>
        <li>
          The handler can't start again while it runs: the I flag stays set until <code>RTI</code>. If a frame takes
          too long, the next one simply starts late, and the game slows down instead of falling apart. Players of old
          console games know this slowdown from busy scenes.
        </li>
        <li>
          The main program is free for something else. Here it has nothing to do, so the handler doesn't even need to
          save the registers, because <code>idle</code> doesn't use them.
        </li>
      </ul>

      <h2>Picture first, thinking second</h2>
      <p>
        The order of the work matters. The NES can only change its picture memory while the picture isn't being drawn:
        in the short gap at the start of each frame, about 2,270 cycles. So the game's handler does all its picture
        updates first, while the gap lasts, and then does everything else: music, controls, and the game logic.
      </p>
      <p>
        That only works if the changes are ready when the frame begins. So the game logic doesn't touch the picture
        at all. It writes down what should change, and the next frame copies it over in one go:
      </p>
      <ul>
        <li>
          The 64 hardware sprites are described by a table of 4 bytes each: y, picture, colour and x. The game builds
          that table in a page of ordinary RAM, $0200–$02FF. At the start of the next frame, a single{' '}
          <code>STA $4014</code> copies the whole page into the picture chip, done by the hardware in 513 cycles.
        </li>
        <li>
          Changes to the background, like a block that breaks, go into a list of "write these bytes to this address",
          which the next frame works through.
        </li>
      </ul>
      <p>
        To hide a sprite, the game doesn't remove it from the table: it moves it below the bottom of the screen, by
        writing y = $F8. Clearing all sprites is a loop that writes $F8 into every fourth byte.
      </p>
      <p>
        The Pixel Chip's screen can be changed at any time, so its exercises draw straight away. The idea is still
        worth keeping: let the logic decide what changes, and do the drawing in one place.
      </p>

      <h2>Pressed or held?</h2>
      <p>
        <code>KEYS_LO</code> shows the keys held right now. That's right for walking, but not for jumping: hold the key
        and the hero would jump again the moment they land. The game reads the controller once per frame, keeps last
        frame's value, and works out which buttons went down in this frame.
      </p>
      <p>
        A button went down if its bit is 1 now and was 0 before. <code>EOR</code> of the two values gives the bits that
        changed. <code>AND</code> with the value now keeps the ones that are down:
      </p>
      <Code>{`
    lda KEYS_LO
    sta keys
    eor old         ; the keys that changed
    and keys        ; ... and are down now
    sta new         ; pressed in this frame
    lda keys
    sta old         ; for the next frame
`}</Code>
      <table className="calc-table">
        <thead>
          <tr>
            <th>Before</th>
            <th>Now</th>
            <th>EOR</th>
            <th>AND now</th>
            <th>Meaning</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>0</td>
            <td>0</td>
            <td>0</td>
            <td>0</td>
            <td>up</td>
          </tr>
          <tr>
            <td>0</td>
            <td>1</td>
            <td>1</td>
            <td>1</td>
            <td>pressed in this frame</td>
          </tr>
          <tr>
            <td>1</td>
            <td>1</td>
            <td>0</td>
            <td>0</td>
            <td>held</td>
          </tr>
          <tr>
            <td>1</td>
            <td>0</td>
            <td>1</td>
            <td>0</td>
            <td>released in this frame</td>
          </tr>
        </tbody>
      </table>
      <p>
        All 8 keys are handled at once, one per bit. Unlike <code>KEY</code>, which only holds the last key pressed,
        two keys pressed in the same frame both show up.
      </p>

      <h2>Jump tables with the table after the JSR</h2>
      <p>
        The game is a big state machine, like the ones at the end of the Pixel Chip lesson. A number says whether
        it's showing the title, playing, or showing the game over screen. Within playing, another number says
        whether a level is being loaded, played or finished, and so on. The game has 18 such tables.
      </p>
      <p>
        Its jump tables look unusual: the list of addresses follows straight after the <code>JSR</code>, in the middle
        of the code:
      </p>
      <Code>{`
    lda mode        ; 0, 1 or 2
    jsr jump_engine
    .word title, play, game_over
`}</Code>
      <p>
        The routine never returns there. It takes the return address off the stack, and that's where the table is:{' '}
        <code>JSR</code> pushes the address of its own last byte, so the table starts one byte after it:
      </p>
      <Code>{`
ptr = $00           ; 2 bytes: where the table is
vec = $02           ; 2 bytes: the routine to jump to

jump_engine:
    asl             ; 2 bytes per entry
    tay
    pla             ; the return address, low byte first
    sta ptr
    pla
    sta ptr+1
    iny             ; +1: the table starts after the JSR
    lda (ptr),y
    sta vec
    iny
    lda (ptr),y
    sta vec+1
    jmp (vec)
`}</Code>
      <p>
        Because the return address has been pulled, the chosen routine's <code>RTS</code> returns to whoever called
        the code that called <code>jump_engine</code>. The table needs no label and no <code>-1</code>, and it sits
        right where it's used, which makes the code easy to read once you know the trick.
      </p>

      <h2>On real machines</h2>
      <p>
        The game we took apart is 32 KB of code and data, plus 8 KB of pictures. Its NMI handler, in order: switches
        the picture off, copies the sprite page with <code>STA $4014</code>, works through the list of background
        changes, switches the picture on again, plays the music, reads the controllers, and runs one frame of the game.
      </p>
      <p>
        One more trick: the score at the top of the screen stays put while the level scrolls. Halfway through the
        frame, the handler waits until the picture chip reports that it has drawn sprite 0, which the game places just
        below the score, and then changes the scroll position. Everything drawn after that moment is scrolled.
      </p>

      <h2>Summary</h2>
      <ul>
        <li>A game runs one pass per frame and must fit into it: 16,667 cycles on the Pixel Chip.</li>
        <li>
          Many console games do the whole frame in the frame interrupt, while the main program waits in a{' '}
          <code>JMP</code> to itself.
        </li>
        <li>
          Picture updates come first, while the picture memory is free. The logic only writes down what should change.
        </li>
        <li>
          Keys pressed in this frame: <code>EOR</code> with last frame's keys, then <code>AND</code> with this frame's.
        </li>
        <li>
          A jump table can follow its <code>JSR</code>. The routine pulls the return address to find it.
        </li>
      </ul>
    </>
  )
}
