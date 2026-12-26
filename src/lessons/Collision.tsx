import { PIXEL_SYMBOLS } from '../machine/pixel'
import { CodeBlock } from './CodeBlock'
import { lessonUrl } from './lessons'

function Code({ children }: { children: string }) {
  return <CodeBlock symbols={PIXEL_SYMBOLS}>{children}</CodeBlock>
}

export function Collision() {
  return (
    <>
      <p className="lead">
        The Pixel Chip's <code>COLLIDE</code> tells you that a sprite hit something, after you've drawn it. Not what it
        hit, and not from which side. A platform game needs to know much more: did the hero land on a block or bump
        into it from below, stomp on an enemy or walk into it? The game we took apart never asks the hardware. It
        works collisions out from the numbers it already has: the objects' positions and the map of the level.
      </p>

      <h2>Boxes</h2>
      <p>
        Each object gets a <em>hitbox</em>: a rectangle given by its left, top, right and bottom edge. The box is often a
        little smaller than the picture, so that touching a pixel of a hat or a shell doesn't count. Comparing boxes is
        quick, and how the picture looks doesn't matter.
      </p>
      <p>
        Two boxes overlap if they overlap both from left to right and from top to bottom. On one axis, that's two
        comparisons: each box's low edge must be at most the other box's high edge.
      </p>
      <p>
        <code>a.left ≤ b.right</code> and <code>b.left ≤ a.right</code>
      </p>
      <p>
        If either one fails, one box is entirely on one side of the other. <code>CMP</code> sets the carry when A is
        at least the operand, so each comparison is a <code>CMP</code> and a <code>BCC</code> to the "apart" case:
      </p>
      <Code>{`
    lda b_right     ; b.right ≥ a.left?
    cmp a_left
    bcc apart
    lda a_right     ; a.right ≥ b.left?
    cmp b_left
    bcc apart
    ; they overlap from left to right
`}</Code>
      <p>
        The game stores the four edges of each box together: left, top, right, bottom. From left to right is 1 byte
        to top to bottom. So the same code checks both axes: run it with X and Y pointing at two boxes, add 1 to X and
        Y, and run it again. A counter of 2 makes the loop.
      </p>
      <p>
        The answer comes back in the carry, a habit from the{' '}
        <a href={lessonUrl('subroutines')}>Subroutines</a> lesson, and here it's free: after the last successful{' '}
        <code>CMP</code> the carry is already set, and after a <code>BCC</code> to "apart" it's already clear.
      </p>
      <p>
        One thing the game has to watch out for: its screen positions are single bytes. A box near the right edge of
        the screen can have its right edge wrap past 255 to a small number. The real routine has extra branches for
        that. The Pixel Chip's screen is only 64 pixels wide, so it can't happen there.
      </p>

      <h2>The level is a map of tiles</h2>
      <p>
        Comparing the hero with every block in the level would take far too long. But blocks sit on a grid, and the
        grid answers "what's at this point?" with arithmetic instead of a search. The game keeps the visible part of
        the level as a map of 16 × 16-pixel blocks, one byte per block, a row after the other.
      </p>
      <p>
        With 16 blocks per row, the block at pixel (x, y) is entry (y ÷ 16) × 16 + x ÷ 16 of the map. Dividing by 16
        is four <code>LSR</code>. And (y ÷ 16) × 16 doesn't need any shifting at all: dividing and then multiplying by
        16 just clears the low 4 bits, so it's <code>AND #%11110000</code>:
      </p>
      <Code>{`
; A = the block at x = X, y = Y, with 16 x 16 blocks and 16 per row
    txa
    lsr
    lsr
    lsr
    lsr             ; x / 16: the column
    sta col
    tya
    and #%11110000  ; (y / 16) * 16: where the row starts
    clc
    adc col
    tax
    lda map,x
`}</Code>
      <p>
        Choosing powers of 2 for the block size and the row length is what makes this so cheap. With blocks of 10
        pixels, you'd need a division.
      </p>

      <h2>Which points to test</h2>
      <p>
        The hero is bigger than a point, so the game tests a few points around them, each a fixed offset from the
        position, kept in small tables. Different points answer different questions:
      </p>
      <ul>
        <li>Two points under the feet: is there ground? Then stop falling.</li>
        <li>A point above the head: did a jump hit a block from below?</li>
        <li>Points at the left and right side: is there a wall?</li>
      </ul>
      <p>
        Two points under the feet, not one, so that the hero can stand at the very edge of a platform, with one foot in
        the air.
      </p>

      <h2>Landing exactly on top</h2>
      <p>
        A falling hero moves several pixels per frame, so they rarely stop exactly on the top of a block. More often,
        the feet end up a few pixels inside it. The game then puts them back on top. The low bits of the position say
        how far into the block the point is, and clearing them gives the block's top edge:
      </p>
      <Code>{`
    lda feet_y
    and #%11110000  ; the top of the block the feet are in
    sec
    sbc #HEIGHT     ; the hero stands on it
    sta py
`}</Code>
      <p>
        That's also why the top speed from the <a href={lessonUrl('fixed-point')}>Fixed-point motion</a> lesson
        matters. As long as the hero moves less than a block per frame, the feet can't skip over a block between two
        frames. At 4 pixels per frame and blocks of 16 pixels, there's plenty of room.
      </p>

      <h2>On real machines</h2>
      <p>
        The NES does have a collision flag of its own, but only for one sprite: sprite 0. The game we took apart uses
        it for the score bar, as a timer, not for collisions at all (see <a href={lessonUrl('frame-loop')}>The frame
        loop</a>). Other machines, like the Commodore 64, report collisions for every sprite, and still many games on
        them use boxes, for the same reasons: they know what was hit, can use boxes smaller than the picture, and can
        ask before anything is drawn.
      </p>
      <p>
        The game's map holds two screens of 16 × 13 blocks, 208 bytes each, at $0500 and $05D0. The level is much
        longer than two screens, so the map only holds the part around the hero, and the lookup picks the screen
        first, from the high byte of x.
      </p>

      <h2>Summary</h2>
      <ul>
        <li>
          Two boxes overlap if on both axes each one's low edge is at most the other one's high edge. Store the edges
          as left, top, right, bottom, and one loop checks both axes.
        </li>
        <li>Return yes or no in the carry. After CMP and BCC, it's often set or clear already.</li>
        <li>
          With blocks of 2ⁿ pixels, the block under a point is a few shifts and an <code>AND</code> away.
        </li>
        <li>
          Test a few points around an object: feet, head, sides. To land, clear the low bits of the feet's position.
        </li>
        <li>Moving less than a block per frame keeps objects from passing through blocks.</li>
      </ul>
    </>
  )
}
