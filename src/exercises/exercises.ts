import type { AsmResult } from '../asm/assembler'
import type { Machine } from '../machine/machine'

export interface Rule {
  /** Shown when the rule is satisfied. */
  description: string
  /** Returns null when satisfied, otherwise a message explaining the failure. */
  check: (ctx: { program: AsmResult; machine: Machine }) => string | null
}

export interface Exercise {
  id: string
  /** Lesson reference, e.g. "1.3 Load and store". */
  lesson: string
  title: string
  /** Paragraphs separated by blank lines; `backticks` mark code. */
  description: string
  starter: string
  /** Reference solution. Its drawing is the goal. Absent for the sandbox. */
  solution?: string
  matchColor?: boolean
  maxBytes?: number
  maxCycles?: number
  rules?: Rule[]
  /** Index into the speed list to preselect. */
  defaultSpeed?: number
}

const atMostLoads = (n: number): Rule => ({
  description: `Uses at most ${n} load instruction${n === 1 ? '' : 's'} (LDA, LDX, LDY).`,
  check: ({ program }) => {
    const loads = program.instructions.filter((i) => /^LD[AXY]$/.test(i.mnemonic)).length
    return loads <= n ? null : `Uses ${loads} load instructions, but only ${n} allowed.`
  },
})

export const EXERCISES: Exercise[] = [
  {
    id: 'first-line',
    lesson: '1.3 Load and store',
    title: 'Your first line',
    description: `The turtle sits in the middle of the screen, facing up. You control it by writing bytes to special addresses: the Turtle Chip's registers.

\`LDA #1\` loads the value 1 into the accumulator. \`STA PEN\` stores it at the address named \`PEN\` ($D003), which puts the pen down.

Now make the turtle move forward 60 pixels by storing 60 in \`FORWARD\`.`,
    starter: `; Put the pen down, then move forward 60 pixels.

    lda #1          ; A = 1
    sta PEN         ; pen down

    ; your code here

    brk             ; stop
`,
    solution: `    lda #1
    sta PEN
    lda #60
    sta FORWARD
    brk
`,
  },
  {
    id: 'corner',
    lesson: '1.3 Load and store',
    title: 'Turn the corner',
    description: `\`TURN\` turns the turtle to the right. A full circle is 256 units, so a right angle is 64.

Draw the goal: forward 40, turn right by a right angle, forward 80.`,
    starter: `    lda #1
    sta PEN

    ; forward 40, right turn, forward 80

    brk
`,
    solution: `    lda #1
    sta PEN
    lda #40
    sta FORWARD
    lda #64
    sta TURN
    lda #80
    sta FORWARD
    brk
`,
  },
  {
    id: 'green-square',
    lesson: '1.3 Load and store',
    title: 'A green square',
    description: `Store a number from 0 to 15 in \`COLOR\` to change the pen color. Green is 5.

Draw a green square with sides of 50 pixels. No loops yet: just write out every step.`,
    starter: `    lda #1
    sta PEN

    ; set the color, then draw four sides

    brk
`,
    solution: `    lda #1
    sta PEN
    lda #5
    sta COLOR
    lda #50
    sta FORWARD
    lda #64
    sta TURN
    lda #50
    sta FORWARD
    lda #64
    sta TURN
    lda #50
    sta FORWARD
    lda #64
    sta TURN
    lda #50
    sta FORWARD
    brk
`,
    matchColor: true,
  },
  {
    id: 'one-load',
    lesson: '1.3 Load and store',
    title: 'One load is enough',
    description: `Storing a value doesn't change the register it came from. \`STA\` copies A to memory, and A keeps its value.

Draw a square with sides of 64 pixels using only a single load instruction.

Hint: \`PEN\` accepts any non-zero value to put the pen down. And how many units is a right angle again?`,
    starter: `    ; Only ONE lda/ldx/ldy allowed!

    brk
`,
    solution: `    lda #64
    sta PEN
    sta FORWARD
    sta TURN
    sta FORWARD
    sta TURN
    sta FORWARD
    sta TURN
    sta FORWARD
    brk
`,
    rules: [atMostLoads(1)],
  },
  {
    id: 'far-right',
    lesson: '2.4 16-bit numbers',
    title: 'Beyond 255',
    description: `The screen is 320 pixels wide, but a byte only goes up to 255. So the turtle's X position has two registers: \`X_LO\` (low byte) and \`X_HI\` (high byte). Writing to them moves the turtle without drawing.

Move the turtle to X = 300, Y = 20 (register \`Y_POS\`), turn it to face down (\`HEADING\` 128) and draw a line 150 pixels long.

Hint: \`<300\` gives the low byte of 300 and \`>300\` gives the high byte. Can you also work them out by hand?`,
    starter: `    ; set X to 300 (two bytes!), Y to 20, heading down

    lda #1
    sta PEN
    lda #150
    sta FORWARD
    brk
`,
    solution: `    lda #<300
    sta X_LO
    lda #>300
    sta X_HI
    lda #20
    sta Y_POS
    lda #128
    sta HEADING
    lda #1
    sta PEN
    lda #150
    sta FORWARD
    brk
`,
  },
  {
    id: 'stairs',
    lesson: '2.3 Overflow and wraparound',
    title: 'Turning left',
    description: `\`TURN\` only turns right. But the heading is a single byte, so it wraps around: 255 + 1 = 0.

Draw a staircase that goes up and to the right: forward 20, right turn, forward 20, left turn, three times.

Which value do you need to store in \`TURN\` to turn left?`,
    starter: `    lda #1
    sta PEN

    ; step 1: up 20, turn right, forward 20, turn left
    ; step 2 ...
    ; step 3 ...

    brk
`,
    solution: `    lda #1
    sta PEN
    lda #20
    sta FORWARD
    lda #64
    sta TURN
    lda #20
    sta FORWARD
    lda #192
    sta TURN
    lda #20
    sta FORWARD
    lda #64
    sta TURN
    lda #20
    sta FORWARD
    lda #192
    sta TURN
    lda #20
    sta FORWARD
    lda #64
    sta TURN
    lda #20
    sta FORWARD
    brk
`,
  },
  {
    id: 'loop-square',
    lesson: '3.2 Branching basics',
    title: 'Loop it',
    description: `Draw a square with sides of 60 pixels. This time, the whole program must fit in 24 bytes, so writing out every side won't work.

Use the X register as a counter: \`LDX #4\` sets it, \`DEX\` decrements it and sets the Z flag when it reaches zero, and \`BNE label\` jumps back while it isn't zero yet.`,
    starter: `    lda #1
    sta PEN
    ldx #4          ; four sides
loop:
    ; draw one side and turn

    ; count down and repeat

    brk
`,
    solution: `    lda #1
    sta PEN
    ldx #4
loop:
    lda #60
    sta FORWARD
    lda #64
    sta TURN
    dex
    bne loop
    brk
`,
    maxBytes: 24,
  },
  {
    id: 'spiral',
    lesson: '2.1 Addition with ADC',
    title: 'Square spiral',
    description: `Draw a spiral: sides of 10, 20, 30 … 150 pixels, with a right turn after each.

Keep the length in A and add 10 each time with \`CLC\` / \`ADC #10\`. Stop with \`CMP #160\` / \`BNE\` once the length reaches 160.

Watch out: you'll need another register to write the turn, so that A keeps its length.`,
    starter: `    lda #1
    sta PEN
    lda #10         ; first side length
loop:
    sta FORWARD

    ; turn right without losing A
    ; add 10 to A
    ; repeat until A is 160

    brk
`,
    solution: `    lda #1
    sta PEN
    lda #10
loop:
    sta FORWARD
    ldx #64
    stx TURN
    clc
    adc #10
    cmp #160
    bne loop
    brk
`,
  },
  {
    id: 'wall',
    lesson: '3.8 Bit testing',
    title: 'Walk to the wall',
    description: `The turtle walks at a strange angle. Draw a line until it reaches the edge of the screen, without calculating the distance.

Move forward one pixel at a time and check \`STATUS\` after every step: bit 7 is set when the turtle is at an edge. \`BIT STATUS\` copies bit 7 into the N flag, so \`BPL\` ("branch if plus", N clear) keeps walking.`,
    starter: `    lda #1
    sta PEN
    lda #40
    sta HEADING     ; a strange angle

walk:
    ; one step forward
    ; check STATUS, keep walking while not at the edge

    brk
`,
    solution: `    lda #1
    sta PEN
    lda #40
    sta HEADING
walk:
    lda #1
    sta FORWARD
    bit STATUS
    bpl walk
    brk
`,
    defaultSpeed: 3,
  },
  {
    id: 'house',
    lesson: '4.3 Indexed addressing',
    title: 'Shapes from a table',
    description: `Programs often keep their data in tables. The house below is described by two tables: the length of each side, and the turn after it. A length of 0 marks the end.

Write a loop that walks through the tables with X as the index: \`LDA lengths,X\` reads the byte at \`lengths + X\`.`,
    starter: `    lda #1
    sta PEN
    ldx #0
next:
    ; load lengths,x, stop if it is 0 (BEQ)
    ; draw it, then turn by turns,x
    ; increase X and repeat

done:
    brk

lengths: .byte 60, 42, 42, 60, 60, 0
turns:   .byte 32, 64, 32, 64, 0
`,
    solution: `    lda #1
    sta PEN
    ldx #0
next:
    lda lengths,x
    beq done
    sta FORWARD
    lda turns,x
    sta TURN
    inx
    jmp next
done:
    brk

lengths: .byte 60, 42, 42, 60, 60, 0
turns:   .byte 32, 64, 32, 64, 0
`,
  },
  {
    id: 'polygons',
    lesson: '6.3 Passing parameters',
    title: 'A polygon subroutine',
    description: `The main program is already written: it calls \`polygon\` three times with \`JSR\`. Write the subroutine.

The calling convention: X = number of sides, Y = turn after each side, and the side length is in the zero page variable \`side\`. The subroutine may change A, X and Y. End it with \`RTS\`.

The whole program must run in at most 280 cycles. That's only possible if nothing inside your loop has to reload A or Y. Remember that a store doesn't change the register it copies from.`,
    starter: `side = $10           ; zero page variable

main:
    lda #1
    sta PEN
    lda #40
    sta side

    lda #40          ; triangle
    sta X_LO
    lda #150
    sta Y_POS
    ldx #3
    ldy #85
    jsr polygon

    lda #140         ; square
    sta X_LO
    lda #0
    sta HEADING
    ldx #4
    ldy #64
    jsr polygon

    lda #220         ; hexagon
    sta X_LO
    lda #0
    sta HEADING
    ldx #6
    ldy #43
    jsr polygon
    brk

; X = sides, Y = turn, side = length
polygon:
    ; your code here
    rts
`,
    solution: `side = $10

main:
    lda #1
    sta PEN
    lda #40
    sta side

    lda #40
    sta X_LO
    lda #150
    sta Y_POS
    ldx #3
    ldy #85
    jsr polygon

    lda #140
    sta X_LO
    lda #0
    sta HEADING
    ldx #4
    ldy #64
    jsr polygon

    lda #220
    sta X_LO
    lda #0
    sta HEADING
    ldx #6
    ldy #43
    jsr polygon
    brk

polygon:
    lda side         ; A = length for the whole loop
@loop:
    sta FORWARD      ; stores don't change A or Y,
    sty TURN         ; so nothing needs reloading
    dex
    bne @loop
    rts
`,
    maxCycles: 280,
  },
  {
    id: 'sandbox',
    lesson: '7.5 Reading input',
    title: 'Sandbox: steer the turtle',
    description: `No goal here: experiment! This program waits for each new frame (\`FRAME\` counts up 60 times a second), moves one pixel and turns when you press an arrow key.

Run it, click the screen and steer with ← and →. Try adding colors on number keys, or using \`RANDOM\`.`,
    starter: `    lda #1
    sta PEN

loop:
    lda FRAME       ; wait for the next frame
@wait:
    cmp FRAME
    beq @wait

    lda #1
    sta FORWARD

    lda KEY         ; reading KEY clears it
    cmp #KEY_LEFT
    beq left
    cmp #KEY_RIGHT
    beq right
    jmp loop

left:
    lda #240        ; 256 - 16: a small left turn
    sta TURN
    jmp loop

right:
    lda #16
    sta TURN
    jmp loop
`,
    defaultSpeed: 4,
  },
]
