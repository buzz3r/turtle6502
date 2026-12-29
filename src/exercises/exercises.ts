import type { AsmResult } from '../cc65/program'
import { FLAG } from '../emu/cpu'
import type { Mode } from '../emu/opcodes'
import type { Chip } from '../machine/chip'
import type { Machine } from '../machine/machine'
import { CYCLES_PER_FRAME } from '../machine/turtle'
import type { ChipId } from './chips'

export interface Rule {
  /** Shown when the rule is satisfied. */
  description: string
  /** Returns null when satisfied, otherwise a message explaining the failure. */
  check: (ctx: { program: AsmResult; machine: Machine<Chip> }) => string | null
}

export interface Exercise {
  id: string
  /** Lesson reference, e.g. "1.3 Load and store". */
  lesson: string
  title: string
  /** One sentence: what you learn here. Shown in the exercise list. */
  learn: string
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
  /** The lesson (see src/lessons) that explains this exercise's topic. */
  lessonId?: string
  /** The starter deliberately doesn't assemble; its error matches this. */
  starterError?: RegExp
  /** The chip the program controls. Default: the Turtle Chip. */
  chip?: ChipId
  /**
   * For programs that never stop, like games: run this many frames and grade
   * what is left then, instead of waiting for BRK or the final RTS.
   */
  frames?: number
  /** Keys pressed and released during such a run. */
  input?: KeyEvent[]
}

/** A key going down or up at the start of a frame (frame 0 = before the program starts). */
export interface KeyEvent {
  frame: number
  key: number
  down: boolean
}

const BRANCHES = ['BCC', 'BCS', 'BEQ', 'BMI', 'BNE', 'BPL', 'BVC', 'BVS', 'JMP']

const atMostLoads = (n: number): Rule => ({
  description: `Uses at most ${n} load instruction${n === 1 ? '' : 's'} (LDA, LDX, LDY).`,
  check: ({ program }) => {
    const loads = program.instructions.filter((i) => /^LD[AXY]$/.test(i.mnemonic)).length
    return loads <= n ? null : `Uses ${loads} load instructions, but only ${n} allowed.`
  },
})

const uses = (mnemonic: string): Rule => ({
  description: `Uses ${mnemonic}.`,
  check: ({ program }) =>
    program.instructions.some((i) => i.mnemonic === mnemonic) ? null : `Doesn't use ${mnemonic} yet.`,
})

const usesMode = (mode: Mode, example: string): Rule => ({
  description: `Uses ${example}.`,
  check: ({ program }) => (program.instructions.some((i) => i.mode === mode) ? null : `Doesn't use ${example} yet.`),
})

const noImmediates: Rule = {
  description: 'No immediate operands (#).',
  check: ({ program }) => {
    const n = program.instructions.filter((i) => i.mode === 'imm').length
    return n ? `Has ${n} immediate operand${n === 1 ? '' : 's'} (#).` : null
  },
}

const noBranchMnemonics: Rule = {
  description: 'No branch or jump mnemonics.',
  check: ({ program }) => {
    const used = [...new Set(program.instructions.map((i) => i.mnemonic).filter((m) => BRANCHES.includes(m)))]
    return used.length ? `Uses ${used.join(', ')}.` : null
  },
}

/** One tooth of the "out of reach" gear: out, along, back in. 40 bytes. */
const TOOTH = `    lda #10
    sta FORWARD
    lda #192        ; left
    sta TURN
    lda #10
    sta FORWARD
    lda #64         ; right
    sta TURN
    lda #10
    sta FORWARD
    lda #64         ; right
    sta TURN
    lda #10
    sta FORWARD
    lda #192        ; left
    sta TURN
`

const gearSide = `${[1, 2, 3, 4].map((n) => `    ; tooth ${n}\n${TOOTH}`).join('')}    lda #64         ; corner
    sta TURN
`

/** Shared by the pointer exercise's starter and solution. */
const SHAPES_MAIN = `shape = $20         ; pointer: $20 = low byte, $21 = high byte

main:
    lda #1
    sta PEN

    lda #<square    ; shape = the address of square
    sta shape
    lda #>square
    sta shape+1
    lda #40
    jsr draw_at

    lda #<triangle
    sta shape
    lda #>triangle
    sta shape+1
    lda #120
    jsr draw_at

    lda #<star
    sta shape
    lda #>star
    sta shape+1
    lda #215
    jsr draw_at
    brk

; Move to X = A, Y = 140, face up, and draw the shape.
draw_at:
    sta X_LO
    lda #140
    sta Y_POS
    lda #0
    sta HEADING
    jsr draw
    rts
`

const SHAPES_DATA = `
square:   .byte 50, 64, 50, 64, 50, 64, 50, 64, 0
triangle: .byte 60, 85, 60, 85, 60, 85, 0
star:     .byte 60, 102, 60, 102, 60, 102, 60, 102, 60, 102, 0
`

/** Shared by the vector exercise's starter and solution. */
const VECTOR_ROUTINES = `
; The shape routines. Each keeps X.
square:
    ldy #4
@loop:
    lda #40
    sta FORWARD
    lda #64
    sta TURN
    dey
    bne @loop
    rts

triangle:
    ldy #3
@loop:
    lda #46
    sta FORWARD
    lda #85
    sta TURN
    dey
    bne @loop
    rts

diamond:
    lda #32
    sta TURN
    ldy #4
@loop:
    lda #30
    sta FORWARD
    lda #64
    sta TURN
    dey
    bne @loop
    rts

; What to draw, left to right. 0 ends the plan.
plan: .word square, triangle, diamond, square, 0
`

const interruptsAtLeast = (n: number, description: string): Rule => ({
  description,
  check: ({ machine }) =>
    machine.interrupts >= n
      ? null
      : machine.interrupts === 0
        ? 'The interrupt handler never ran.'
        : `The interrupt handler ran ${machine.interrupts} times, but should run at least ${n} times.`,
})

/** The program ran for about this many frames (one frame either way). */
const takesFrames = (frames: number): Rule => ({
  description: `Takes ${frames} frames (${frames / 60} s).`,
  check: ({ machine }) => {
    const took = Math.round(machine.cpu.cycles / CYCLES_PER_FRAME)
    return Math.abs(took - frames) <= 1 ? null : `Took ${took} frames instead of ${frames}.`
  },
})

const avoids = (mnemonic: string): Rule => ({
  description: `Doesn't use ${mnemonic}.`,
  check: ({ program }) =>
    program.instructions.some((i) => i.mnemonic === mnemonic) ? `Uses ${mnemonic}, which isn't allowed here.` : null,
})

/** The program ends with the D flag clear, as the rest of the program expects. */
const decimalModeOff: Rule = {
  description: 'Turns decimal mode off again (CLD).',
  check: ({ machine }) =>
    machine.cpu.flag(FLAG.D) ? 'Decimal mode is still on at the end. Turn it off with CLD after adding.' : null,
}

export const EXERCISES: Exercise[] = [
  {
    id: 'first-line',
    lesson: 'Basics · Load and store',
    lessonId: 'first-steps',
    title: 'Your first line',
    learn: 'Load a value with LDA and store it in a memory-mapped register with STA.',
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
    lesson: 'Basics · Load and store',
    lessonId: 'first-steps',
    title: 'Turn the corner',
    learn: 'Combine a sequence of stores to move and turn the turtle.',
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
    lesson: 'Basics · Load and store',
    lessonId: 'first-steps',
    title: 'A green square',
    learn: 'Write a program step by step, and change the pen color.',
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
    lesson: 'Basics · Load and store',
    lessonId: 'first-steps',
    title: 'One load is enough',
    learn: 'A store copies a register to memory without changing the register.',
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
    lesson: '16-bit numbers',
    lessonId: 'add-subtract',
    title: 'Beyond 255',
    learn: 'Split numbers above 255 into a low byte and a high byte.',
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
    lesson: 'Overflow and wraparound',
    lessonId: 'signed-numbers',
    title: 'Turning left',
    learn: 'Bytes wrap around at 256, so adding 192 is the same as subtracting 64.',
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
    lesson: 'Branching basics',
    title: 'Loop it',
    learn: 'Count down with DEX and repeat with BNE until the Z flag is set.',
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
    lessonId: 'branches',
  },
  {
    id: 'spiral',
    lesson: 'Addition with ADC',
    lessonId: 'add-subtract',
    title: 'Square spiral',
    learn: 'Add with CLC and ADC, and end a loop with CMP.',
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
    id: 'house',
    lesson: 'Indexed addressing',
    title: 'Shapes from a table',
    learn: 'Walk through data tables with indexed addressing (LDA table,X).',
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
    lessonId: 'indexed',
  },
  {
    id: 'sos',
    lesson: 'Numbers · Signed bytes',
    lessonId: 'signed-numbers',
    title: 'Morse code',
    learn: "Negative numbers in two's complement, the N flag and BMI.",
    description: `Draw SOS in Morse code along one line: three short marks, three long marks, three short marks, with gaps between them.

The table \`signals\` holds the whole message, and the starter already reads it one byte at a time until it reaches 0. Your job is to finish the loop, so that each value moves the turtle forward:

A positive value is a mark. Put the pen down and go forward that many pixels.

A negative value is a gap. Lift the pen and go forward the same distance without the minus sign: −8 means 8 pixels with the pen up.

How do you tell them apart? A byte is just 8 bits, and whether $F8 means 248 or −8 is up to you. In two's complement, bit 7 is the sign: $00–$7F are 0 to 127, and $80–$FF stand for −128 to −1. A load copies bit 7 into the N flag, so \`BMI\` (branch if minus) jumps for negative values.

To turn −8 into 8, negate it: flip all bits with \`EOR #$FF\`, then \`CLC\` and \`ADC #1\`. Any value other than 0 in \`PEN\` puts the pen down, and storing 0 lifts it. Y is 0 the whole time, so \`STY PEN\` is a quick way to lift it.

ca65 won't put a negative number in a byte by itself, so the table writes \`<-8\`: the low byte of −8, which is its two's complement form, $F8.`,
    starter: `    lda #64
    sta X_LO
    lda #100
    sta Y_POS
    lda #64
    sta HEADING     ; face right
    ldx #0
    ldy #0          ; Y stays 0, handy for "pen up"
next:
    lda signals,x
    beq done        ; 0 = end of message
    ; negative? branch to a gap
    ; positive: pen down, go forward A pixels

    inx
    jmp next

    ; gap: pen up, negate A, go forward A pixels, then continue with the next byte

done:
    brk

signals:
    .byte 6, <-8, 6, <-8, 6, <-24       ; S
    .byte 20, <-8, 20, <-8, 20, <-24    ; O
    .byte 6, <-8, 6, <-8, 6, 0          ; S
`,
    solution: `    lda #64
    sta X_LO
    lda #100
    sta Y_POS
    lda #64
    sta HEADING
    ldx #0
    ldy #0
next:
    lda signals,x
    beq done
    bmi gap         ; bit 7 set: negative
    sta PEN         ; any non-zero value puts the pen down
    sta FORWARD
    inx
    jmp next
gap:
    sty PEN         ; pen up
    eor #$ff        ; negate: flip all bits ...
    clc
    adc #1          ; ... and add 1
    sta FORWARD
    inx
    jmp next
done:
    brk

signals:
    .byte 6, <-8, 6, <-8, 6, <-24
    .byte 20, <-8, 20, <-8, 20, <-24
    .byte 6, <-8, 6, <-8, 6, 0
`,
  },
  {
    id: 'fence',
    lesson: 'Numbers · Multi-byte numbers',
    lessonId: 'add-subtract',
    title: 'A fence across the screen',
    learn: 'Add and compare 16-bit numbers by passing the carry from byte to byte.',
    description: `Draw a fence of posts across the screen, one every 36 pixels. Start at X = 16 and stop as soon as the next position would be 320 or more, the right edge of the screen. That gives 9 posts, at X = 16, 52, 88 … 304.

The starter already draws the first post. Add 36 to the position after each post, and loop back to \`post\` while the position is still below 320.

The screen is 320 pixels wide, so the position needs two bytes. Add multi-byte numbers the way you add on paper: start with the low byte and let the carry flag take whatever doesn't fit over to the high byte. \`CLC\` before the first \`ADC\`. On the high byte, \`ADC #0\` adds just the carry.

To compare two-byte numbers, subtract them with \`SEC\` and \`SBC\`, low byte first, and ignore the result. Only the carry matters: it ends up clear if the first number was smaller.`,
    starter: `posx = $10          ; 16-bit position: posx (low), posx+1 (high)

    lda #1
    sta PEN
    lda #16         ; posx = 16
    sta posx
    lda #0
    sta posx+1
post:
    lda posx        ; jump to (posx, 160)
    sta X_LO
    lda posx+1
    sta X_HI
    lda #160
    sta Y_POS
    lda #50
    sta FORWARD     ; draw one post

    ; posx = posx + 36, both bytes

    ; repeat while posx < 320

    brk
`,
    solution: `posx = $10

    lda #1
    sta PEN
    lda #16
    sta posx
    lda #0
    sta posx+1
post:
    lda posx
    sta X_LO
    lda posx+1
    sta X_HI
    lda #160
    sta Y_POS
    lda #50
    sta FORWARD

    clc             ; posx = posx + 36
    lda posx
    adc #36
    sta posx
    lda posx+1
    adc #0          ; add the carry from the low byte
    sta posx+1

    sec             ; posx - 320: only the carry matters
    lda posx
    sbc #<320
    lda posx+1
    sbc #>320
    bcc post        ; carry clear: posx < 320
    brk
`,
  },
  {
    id: 'shrink',
    lesson: 'Arithmetic · Subtraction with SBC',
    lessonId: 'add-subtract',
    title: 'Spiral inwards',
    learn: 'Subtract with SEC and SBC, and spot a borrow in the carry flag.',
    description: `\`SBC\` subtracts a value from A, and also subtracts 1 if the carry is clear. The carry works as an inverted "borrow", so set it with \`SEC\` before you subtract.

Afterwards, the carry tells you whether the result fit. It's still set if no borrow was needed. It's clear if the result went below zero and wrapped around.

Draw an inward spiral: sides of 155, 145, 135 … 5 pixels with a right turn after each. Stop as soon as subtracting 10 needs a borrow. You won't need \`CMP\`.`,
    starter: `    lda #80
    sta X_LO
    lda #185
    sta Y_POS
    lda #1
    sta PEN
    lda #155        ; first side length
loop:
    sta FORWARD

    ; turn right without losing A
    ; subtract 10 from A
    ; repeat while that didn't borrow

    brk
`,
    solution: `    lda #80
    sta X_LO
    lda #185
    sta Y_POS
    lda #1
    sta PEN
    lda #155
loop:
    sta FORWARD
    ldx #64
    stx TURN
    sec             ; no borrow yet
    sbc #10
    bcs loop        ; carry still set: no borrow, result >= 0
    brk
`,
    rules: [uses('SEC'), avoids('CMP')],
  },
  {
    id: 'doubling',
    lesson: 'Arithmetic · Shift left with ASL',
    title: 'Doubling spiral',
    learn: 'Multiply by two with ASL, which pushes the top bit into the carry.',
    description: `In decimal, appending a 0 multiplies a number by ten. In binary, it doubles the number. \`ASL A\` (arithmetic shift left) moves all bits of A one place to the left. A 0 comes in at the bottom, and the top bit falls out into the carry.

Draw a spiral whose sides double: 2, 4, 8 … 128 pixels, turning right after each. Stop when the 1 bit falls out of A into the carry, without using \`CMP\`.`,
    starter: `    lda #60
    sta Y_POS
    lda #1
    sta PEN
    lda #2          ; first side length
loop:
    sta FORWARD

    ; turn right without losing A
    ; double A
    ; repeat until a bit falls into the carry

    brk
`,
    solution: `    lda #60
    sta Y_POS
    lda #1
    sta PEN
    lda #2
loop:
    sta FORWARD
    ldx #64
    stx TURN
    asl a           ; double; bit 7 goes to the carry
    bcc loop
    brk
`,
    rules: [uses('ASL'), avoids('CMP')],
    lessonId: 'shift-and-rotate',
  },
  {
    id: 'doubling-16',
    lesson: 'Arithmetic · Doubling 16-bit numbers',
    title: 'Doubling past 255',
    learn: 'Double a 16-bit number: ASL the low byte, then ROL the high byte to catch the carry.',
    description: `Draw 6 fence posts at X = 9, 18, 36, 72, 144 and 288. Each post is twice as far from the left edge as the one before. The starter already draws a post at \`posx\` and counts the posts in X. All that's missing is doubling \`posx\` after each post.

The last post is beyond 255, so \`posx\` needs two bytes. \`ASL posx\` doubles the low byte, but its bit 7 falls out into the carry. \`ROL posx+1\` (rotate left) doubles the high byte and takes that carry in at bit 0, so the bit moves over to the high byte instead of getting lost.

Try it with only \`ASL posx\` first: 144 doubled is 288, which is $0120. The low byte keeps $20, and the last post lands at 32.`,
    starter: `posx = $10          ; 16-bit position: posx (low), posx+1 (high)

    lda #1
    sta PEN
    lda #9          ; posx = 9
    sta posx
    lda #0
    sta posx+1
    ldx #6          ; 6 posts
post:
    lda posx        ; jump to (posx, 150)
    sta X_LO
    lda posx+1
    sta X_HI
    lda #150
    sta Y_POS
    lda #60
    sta FORWARD     ; draw one post

    ; double posx, both bytes

    dex
    bne post
    brk
`,
    solution: `posx = $10

    lda #1
    sta PEN
    lda #9
    sta posx
    lda #0
    sta posx+1
    ldx #6
post:
    lda posx
    sta X_LO
    lda posx+1
    sta X_HI
    lda #150
    sta Y_POS
    lda #60
    sta FORWARD

    asl posx        ; low byte: bit 7 goes into the carry
    rol posx+1      ; high byte: the carry comes in at bit 0

    dex
    bne post
    brk
`,
    rules: [uses('ROL')],
    lessonId: 'shift-and-rotate',
  },
  {
    id: 'barcode',
    lesson: 'Arithmetic · Rotate with ROL',
    title: 'A 16-bit barcode',
    learn: 'Shift a multi-byte number in memory with ASL and ROL.',
    description: `\`ROL\` (rotate left) works like \`ASL\`, except that the old carry comes in at the bottom instead of a 0. That's how you shift a number that spans several bytes: \`ASL\` the low byte, then \`ROL\` the high byte. The carry moves the bit that falls out of the low byte into the high byte.

Shifts and rotates also work directly on memory: \`ASL code\` shifts the byte at \`code\` and leaves A alone.

Draw the 16-bit number $C35A as a barcode, highest bit first: a 1 is a tall bar (40 pixels), a 0 a short one (16). Each shift of the whole number pushes its next bit into the carry.`,
    starter: `code = $10          ; 16-bit number: code (low), code+1 (high)
barx = $12

    lda #$5a        ; code = $C35A
    sta code
    lda #$c3
    sta code+1
    lda #1
    sta PEN
    lda #96
    sta barx
    ldx #16         ; 16 bits
bar:
    lda barx        ; go to the bottom of the next bar
    sta X_LO
    clc
    adc #8
    sta barx
    lda #140
    sta Y_POS

    ; shift code left, so its top bit lands in the carry
    ; carry set: draw 40 pixels, clear: draw 16

    dex
    bne bar
    brk
`,
    solution: `code = $10
barx = $12

    lda #$5a
    sta code
    lda #$c3
    sta code+1
    lda #1
    sta PEN
    lda #96
    sta barx
    ldx #16
bar:
    lda barx
    sta X_LO
    clc
    adc #8
    sta barx
    lda #140
    sta Y_POS

    asl code        ; low byte: bit 7 goes to the carry
    rol code+1      ; high byte: carry in, bit 7 out to the carry
    lda #16         ; LDA doesn't change the carry
    bcc short
    lda #40
short:
    sta FORWARD

    dex
    bne bar
    brk
`,
    rules: [uses('ROL')],
    lessonId: 'shift-and-rotate',
  },
  {
    id: 'odd-even',
    lesson: 'Arithmetic · Shift right with LSR',
    title: 'Odd or even',
    learn: 'Halve a number with LSR and test whether it is odd.',
    description: `\`LSR A\` (logical shift right) moves all bits of A one place to the right, which halves the number and drops the remainder. A 0 comes in at the top, and the lowest bit falls into the carry.

The lowest bit is the remainder after halving, and it's 1 exactly when a number is odd. So \`LSR\` followed by \`BCS\` or \`BCC\` is a quick odd/even test.

Draw the sides from the table, turning 32 units after each. Odd lengths are red (2), even ones green (5).`,
    starter: `RED   = 2
GREEN = 5

    lda #100
    sta X_LO
    lda #130
    sta Y_POS
    lda #1
    sta PEN
    ldx #0
next:
    lda sides,x
    beq done
    ; set COLOR: red if the length is odd, green if it's even

    lda sides,x
    sta FORWARD
    lda #32
    sta TURN
    inx
    jmp next
done:
    brk

sides: .byte 30, 45, 60, 25, 50, 35, 40, 55, 0
`,
    solution: `RED   = 2
GREEN = 5

    lda #100
    sta X_LO
    lda #130
    sta Y_POS
    lda #1
    sta PEN
    ldx #0
next:
    lda sides,x
    beq done
    lsr a           ; bit 0 goes to the carry
    lda #GREEN
    bcc even
    lda #RED
even:
    sta COLOR
    lda sides,x
    sta FORWARD
    lda #32
    sta TURN
    inx
    jmp next
done:
    brk

sides: .byte 30, 45, 60, 25, 50, 35, 40, 55, 0
`,
    matchColor: true,
    rules: [uses('LSR')],
    lessonId: 'shift-and-rotate',
  },
  {
    id: 'times-ten',
    lesson: 'Arithmetic · Multiplication',
    title: 'Times ten',
    learn: 'Multiply by ten without a multiply instruction: shifts plus one addition.',
    description: `Draw the digits from the table as a bar chart, each bar ten times its digit tall. The table ends with $FF, because 0 is a valid digit. The digits 4, 9, 6, 0, 8, 5, 2 give bars of 40, 90, 60, 0, 80, 50 and 20 pixels.

The starter already does the rest: it moves to the bottom of each bar, 40 pixels apart, loads the next digit into A, stops at $FF, and draws A pixels upwards with \`STA FORWARD\`. Your job is the line \`; multiply A by ten\`: turn the digit in A into ten times the digit, still in A.

The 6502 has no multiply instruction, but it can double: \`ASL A\` shifts all bits one place left, which multiplies by 2. Ten isn't a power of two, but it's 2 × 5, and 5 is 4 + 1. So multiply in four steps:

First store a copy of the digit in \`digit\`, because the shifts are about to change A. Then \`ASL A\` twice to get 4 × the digit. Add the copy with \`CLC\` and \`ADC digit\` to get 5 × the digit. One more \`ASL A\` doubles that to 10 ×.

For the digit 9: 9 → 18 → 36 → 36 + 9 = 45 → 90.

Multiplying by ten comes up whenever a program reads a number one digit at a time. For the digits 2, 1, 7 it computes (2 × 10 + 1) × 10 + 7 = 217.`,
    starter: `digit = $10
barx  = $11

    lda #1
    sta PEN
    lda #40
    sta barx
    ldx #0
next:
    lda barx        ; go to the bottom of the next bar
    sta X_LO
    clc
    adc #40
    sta barx
    lda #180
    sta Y_POS

    lda digits,x
    cmp #$ff        ; end of the table?
    beq done
    ; multiply A by ten

    sta FORWARD
    inx
    jmp next
done:
    brk

digits: .byte 4, 9, 6, 0, 8, 5, 2, $ff
`,
    solution: `digit = $10
barx  = $11

    lda #1
    sta PEN
    lda #40
    sta barx
    ldx #0
next:
    lda barx
    sta X_LO
    clc
    adc #40
    sta barx
    lda #180
    sta Y_POS

    lda digits,x
    cmp #$ff
    beq done
    sta digit       ; keep the original
    asl a           ; x2
    asl a           ; x4
    clc
    adc digit       ; x5
    asl a           ; x10
    sta FORWARD
    inx
    jmp next
done:
    brk

digits: .byte 4, 9, 6, 0, 8, 5, 2, $ff
`,
    rules: [uses('ASL')],
    lessonId: 'shift-and-rotate',
  },
  {
    id: 'wall',
    lesson: 'Bits · Testing with BIT',
    lessonId: 'bits-and-masks',
    title: 'Walk to the wall',
    learn: 'Poll a hardware status bit with BIT and BPL.',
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
    id: 'dashes',
    lesson: 'Bits · Flipping with EOR',
    lessonId: 'bits-and-masks',
    title: 'A dashed square',
    learn: 'Toggle a bit with EOR: what was 1 becomes 0, and the other way round.',
    description: `Draw the square with dashed lines: each side is 6 pieces of 10 pixels, and the pen goes up and down after every piece.

Reading \`PEN\` gives 1 when the pen is down and 0 when it's up. \`EOR #1\` flips bit 0: 1 becomes 0, 0 becomes 1. So load \`PEN\`, flip it and store it back, and the pen does the opposite of what it did before.`,
    starter: `    lda #1
    sta PEN
    ldy #4          ; 4 sides
side:
    ldx #6          ; 6 pieces of 10 pixels
piece:
    lda #10
    sta FORWARD
    ; flip the pen: down becomes up, up becomes down

    dex
    bne piece
    lda #64
    sta TURN
    dey
    bne side
    brk
`,
    solution: `    lda #1
    sta PEN
    ldy #4
side:
    ldx #6
piece:
    lda #10
    sta FORWARD
    lda PEN         ; 1 if the pen is down
    eor #1          ; flip bit 0
    sta PEN
    dex
    bne piece
    lda #64
    sta TURN
    dey
    bne side
    brk
`,
    rules: [uses('EOR')],
  },
  {
    id: 'snap',
    lesson: 'Bits · Clear and set bits',
    lessonId: 'bits-and-masks',
    title: 'Snap to the grid',
    learn: 'Clear the low bits with AND to round down, and set bits with ORA.',
    description: `The posts in the table stand anywhere. Line them up: move each one to the middle of its 16-pixel cell. A post at 37 is in the cell from 32 to 47, so it moves to 40. One at 70 moves to 72.

Two instructions do it, with no arithmetic:

1. \`AND #%11110000\` clears the low 4 bits. That rounds down to a multiple of 16: the left edge of the cell.
2. \`ORA #%00001000\` sets bit 3, which adds 8: the middle of the cell.`,
    starter: `    lda #1
    sta PEN
    ldx #0
post:
    lda xs,x        ; where the post is now
    beq done
    ; move A to the middle of its 16-pixel cell

    sta X_LO
    lda #140
    sta Y_POS
    lda #30
    sta FORWARD
    inx
    jmp post
done:
    brk

xs: .byte 37, 70, 101, 130, 199, 230, 0
`,
    solution: `    lda #1
    sta PEN
    ldx #0
post:
    lda xs,x
    beq done
    and #%11110000  ; the left edge of the cell
    ora #%00001000  ; plus 8: the middle
    sta X_LO
    lda #140
    sta Y_POS
    lda #30
    sta FORWARD
    inx
    jmp post
done:
    brk

xs: .byte 37, 70, 101, 130, 199, 230, 0
`,
    rules: [uses('AND'), uses('ORA')],
  },
  {
    id: 'read-the-bits',
    lesson: 'Bits · Testing with AND',
    lessonId: 'bits-and-masks',
    title: 'Read the bits',
    learn: 'Test one bit of a byte with AND and a mask, and branch on the Z flag.',
    description: `Draw the byte \`pattern\` as 8 posts, bit 7 on the left: a tall post (40 pixels) for a 1, a short one (16 pixels) for a 0.

This time, don't shift the byte. The table \`masks\` has one byte per post, each with just one bit set. \`AND masks,x\` clears every bit of A except the one for post X. If that bit was 0, the result is 0 and the Z flag is set: \`BEQ\` jumps. If it was 1, the result isn't 0.

\`AND\` changes A, so load \`pattern\` again for every post.`,
    starter: `posx = $10

    lda #1
    sta PEN
    lda #100
    sta posx
    ldx #0
post:
    lda posx        ; go to the bottom of the next post
    sta X_LO
    clc
    adc #12
    sta posx
    lda #140
    sta Y_POS

    ; test the bit of pattern that masks,x picks out
    ; set: 40 pixels, clear: 16
    lda #16
    sta FORWARD

    inx
    cpx #8
    bne post
    brk

pattern: .byte %10110010
masks:   .byte %10000000, %01000000, %00100000, %00010000
         .byte %00001000, %00000100, %00000010, %00000001
`,
    solution: `posx = $10

    lda #1
    sta PEN
    lda #100
    sta posx
    ldx #0
post:
    lda posx
    sta X_LO
    clc
    adc #12
    sta posx
    lda #140
    sta Y_POS

    lda pattern
    and masks,x     ; only the bit for this post is left
    beq short       ; 0: the bit was clear
    lda #40
    bne draw        ; A isn't 0: always jumps
short:
    lda #16
draw:
    sta FORWARD

    inx
    cpx #8
    bne post
    brk

pattern: .byte %10110010
masks:   .byte %10000000, %01000000, %00100000, %00010000
         .byte %00001000, %00000100, %00000010, %00000001
`,
    rules: [uses('AND'), avoids('ASL'), avoids('LSR'), avoids('ROL'), avoids('ROR')],
  },
  {
    id: 'digits',
    lesson: 'Arithmetic · Division',
    lessonId: 'division',
    title: 'Digits as posts',
    learn: 'Divide by 10 to split a number into its decimal digits.',
    description: `Draw the decimal digits of \`number\` as posts, 10 pixels for each point of the digit. 173 gives posts of 10, 70 and 30 pixels, from left to right.

The main program is written. It calls \`div10\` three times. Each call gives one digit, the ones first, so the posts are drawn from right to left. Write \`div10\`:

- In: A, the number.
- Out: A = the number ÷ 10, and the remainder in \`rem\`.
- It may change X, but must keep Y: Y counts the digits.

The simplest way is to subtract 10 until it doesn't fit, counting in X how many times it did.`,
    starter: `value = $10         ; what's left of the number
rem   = $11         ; div10 puts the remainder here
posx  = $12         ; x of the next post
tmp   = $13

    lda #1
    sta PEN
    lda number
    sta value
    lda #200        ; the ones go on the right
    sta posx
    ldy #3          ; 3 digits
digit:
    lda value
    jsr div10       ; A = value / 10, rem = value mod 10
    sta value
    lda posx        ; go to the bottom of the post
    sta X_LO
    lda #150
    sta Y_POS
    lda rem         ; height = digit * 10
    asl a           ; * 2
    sta tmp
    asl a
    asl a           ; * 8
    clc
    adc tmp         ; * 8 + * 2 = * 10
    sta FORWARD
    lda posx        ; the next digit goes to the left
    sec
    sbc #20
    sta posx
    dey
    bne digit
    brk

; A = A / 10, and the remainder in rem. Keeps Y.
div10:
    ; your code here
    rts

number: .byte 173
`,
    solution: `value = $10
rem   = $11
posx  = $12
tmp   = $13

    lda #1
    sta PEN
    lda number
    sta value
    lda #200
    sta posx
    ldy #3
digit:
    lda value
    jsr div10
    sta value
    lda posx
    sta X_LO
    lda #150
    sta Y_POS
    lda rem
    asl a
    sta tmp
    asl a
    asl a
    clc
    adc tmp
    sta FORWARD
    lda posx
    sec
    sbc #20
    sta posx
    dey
    bne digit
    brk

div10:
    ldx #0          ; the quotient
    sec
@loop:
    sbc #10
    bcc @done       ; below zero: 10 didn't fit any more
    inx
    bcs @loop       ; the carry is still set: always jumps
@done:
    adc #10         ; undo the last subtraction: the remainder
    sta rem
    txa
    rts

number: .byte 173
`,
  },
  {
    id: 'bcd-score',
    lesson: 'Arithmetic · Decimal mode',
    lessonId: 'division',
    title: 'Keep score in decimal',
    learn: 'Count in BCD with SED and ADC, and switch back to binary with CLD.',
    description: `Add up the points in the table to a 4-digit score. The score is in BCD: each half of a byte is one decimal digit, so $0179 means 179. The routine \`show\` draws the 4 digits as posts, 10 pixels per point.

In binary, the sum would come out as $010D, with a "digit" of 13. Add in decimal mode instead:

1. \`SED\` turns decimal mode on.
2. Add \`points,x\` to \`score\` with \`CLC\` and \`ADC\`, then add the carry to \`score+1\` with \`ADC #0\`.
3. \`CLD\` turns it off again.

Don't forget step 3. \`show\` adds numbers too, and it expects binary.`,
    starter: `score = $10         ; 4 digits in BCD: score+1 = the left two, score = the right two
posx  = $12
tmp   = $13

    lda #0
    sta score
    sta score+1
    ldx #0
add:
    lda points,x
    beq done
    ; add points,x to the score, in decimal mode

    inx
    jmp add
done:
    jsr show
    brk

; Draw the 4 digits of score as posts.
show:
    lda #1
    sta PEN
    lda #100
    sta posx
    lda score+1
    jsr two_digits
    lda score
    jmp two_digits  ; JSR + RTS in one

; Draw the two digits in A.
two_digits:
    pha
    lsr a
    lsr a
    lsr a
    lsr a           ; the left digit
    jsr post
    pla
    and #$0F        ; the right digit
    jmp post

; Draw a post of A * 10 pixels at posx, then move posx on.
post:
    asl a
    sta tmp         ; * 2
    asl a
    asl a           ; * 8
    clc
    adc tmp         ; * 10
    ldy posx
    sty X_LO
    ldy #150
    sty Y_POS
    sta FORWARD
    lda posx
    clc
    adc #30
    sta posx
    rts

points: .byte $45, $38, $27, $60, $09, 0
`,
    solution: `score = $10
posx  = $12
tmp   = $13

    lda #0
    sta score
    sta score+1
    ldx #0
add:
    lda points,x
    beq done
    sed             ; decimal mode on
    clc
    lda score
    adc points,x
    sta score
    lda score+1
    adc #0          ; the carry goes into the left two digits
    sta score+1
    cld             ; and off again
    inx
    jmp add
done:
    jsr show
    brk

show:
    lda #1
    sta PEN
    lda #100
    sta posx
    lda score+1
    jsr two_digits
    lda score
    jmp two_digits

two_digits:
    pha
    lsr a
    lsr a
    lsr a
    lsr a
    jsr post
    pla
    and #$0F
    jmp post

post:
    asl a
    sta tmp
    asl a
    asl a
    clc
    adc tmp
    ldy posx
    sty X_LO
    ldy #150
    sty Y_POS
    sta FORWARD
    lda posx
    clc
    adc #30
    sta posx
    rts

points: .byte $45, $38, $27, $60, $09, 0
`,
    rules: [uses('SED')],
  },
  {
    id: 'squares',
    lesson: 'Subroutines · JSR and RTS',
    lessonId: 'subroutines',
    title: 'Nested squares',
    learn: 'Write your own subroutine and call it with JSR and RTS.',
    description: `\`JSR square\` (jump to subroutine) pushes the return address onto the stack and jumps to \`square\`. \`RTS\` (return from subroutine) pulls that address off again and continues right after the \`JSR\`. So you can call a subroutine from anywhere, as often as you like.

Write a subroutine \`square\` that draws a square with side length A. Then call it three times to draw nested squares of 30, 60 and 90 pixels.

The whole program may be at most 40 bytes, so writing the squares out three times won't fit.`,
    starter: `main:
    lda #1
    sta PEN
    ; call square with A = 30, 60 and 90

    brk

; Draws a square. A = side length.
square:
    ; your code here
    rts
`,
    solution: `main:
    lda #1
    sta PEN
    lda #30
    jsr square
    lda #60
    jsr square
    lda #90
    jsr square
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
    rts
`,
    maxBytes: 40,
  },
  {
    id: 'fan',
    lesson: 'Subroutines · Calls within calls',
    lessonId: 'subroutines',
    title: 'A fan of squares',
    learn: 'Call subroutines from subroutines, and keep track of the registers they change.',
    description: `Subroutines can call other subroutines. Each \`JSR\` pushes one more return address, and each \`RTS\` pulls the most recent one, so the stack always knows the way back.

Write \`fan\`: it draws 8 squares by calling the finished \`square\` subroutine, turning 24 units after each square.

Read the comment above \`square\` first: it changes X and Y. A counter in one of those registers would be destroyed by every call. Keep the counter in the zero page variable \`petals\` instead. \`DEC petals\` counts it down and sets the Z flag.`,
    starter: `petals = $10        ; zero page variable

main:
    lda #1
    sta PEN
    lda #30
    jsr fan
    ldx #0
    stx HEADING     ; face up again
    lda #60
    jsr fan
    brk

; Draws 8 squares, turning 24 after each. A = side length.
fan:
    ; your code here
    rts

; Draws a square. A = side length.
; Keeps A, changes X and Y.
square:
    ldx #4
    ldy #64
@loop:
    sta FORWARD
    sty TURN
    dex
    bne @loop
    rts
`,
    solution: `petals = $10

main:
    lda #1
    sta PEN
    lda #30
    jsr fan
    ldx #0
    stx HEADING
    lda #60
    jsr fan
    brk

fan:
    ldx #8
    stx petals      ; square changes X and Y, so count in memory
@loop:
    jsr square      ; keeps A
    ldx #24
    stx TURN
    dec petals
    bne @loop
    rts

square:
    ldx #4
    ldy #64
@loop:
    sta FORWARD
    sty TURN
    dex
    bne @loop
    rts
`,
  },
  {
    id: 'polygons',
    lesson: 'Passing parameters',
    lessonId: 'subroutines',
    title: 'A polygon subroutine',
    learn: 'Pass parameters in registers and zero page, and write a tight inner loop.',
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
    id: 'jump-table',
    lesson: 'Subroutines · RTS as a jump',
    title: 'Jump table',
    learn: 'Pick a routine from a table of addresses and jump to it with PHA, PHA, RTS.',
    description: `Draw a square wave from a list of commands. The main loop reads each command and calls \`dispatch\`. Write \`dispatch\`: it must call the routine that belongs to the command in A, without comparing.

\`table\` holds the addresses of the four routines, two bytes each, in command order: \`fwd\` for command 1, \`left\` for 2, \`right\` for 3, \`color\` for 4.

The trick is that \`RTS\` doesn't check where its address came from. It pulls two bytes from the stack, adds 1 and jumps there. So you push the routine's address yourself and "return" into it:

1. Find the entry. Commands start at 1 (0 ends the list), but the first entry is entry 0, so subtract 1 (\`SEC\`, then \`SBC #1\`). Each entry is two bytes, so double it with \`ASL\`, and move it to X with \`TAX\`. For example, command 3 becomes 3 − 1 = 2, times 2 = 4: \`right\` is at \`table+4\`.
2. Push the entry's high byte (\`table+1,x\`) with \`PHA\`, then its low byte (\`table,x\`). \`RTS\` pulls the low byte first, so it has to go on last.
3. \`RTS\`: it "returns" into the routine. When that routine ends with its own \`RTS\`, it returns to the main loop, because the main loop's \`JSR\` put that address on the stack.

One more detail: the table says \`fwd-1\`, not \`fwd\`. \`JSR\` pushes the address of its own last byte, not of the next instruction, so \`RTS\` adds 1 to what it pulls. Storing each address minus 1 makes \`RTS\` land exactly on the routine. This has nothing to do with the subtraction in step 1, which turns a command number into an entry number.`,
    starter: `    lda #1
    sta PEN
    lda #40         ; start on the left
    sta X_LO

    ldy #0          ; Y = position in the command list
next:
    lda commands,y
    beq done        ; 0 ends the list
    jsr dispatch
    iny
    bne next
done:
    brk

; Calls the routine for command A (1 to 4) through the table.
dispatch:
    ; your code here
    rts

; The routines. Each one keeps Y.
fwd:
    lda #20
    sta FORWARD
    rts
left:
    lda #192
    sta TURN
    rts
right:
    lda #64
    sta TURN
    rts
color:
    inc COLOR
    rts

table: .word fwd-1, left-1, right-1, color-1

; 1 = forward 20, 2 = turn left, 3 = turn right, 4 = next color, 0 = end
commands:
    .byte 1, 3, 1, 3, 1, 2, 1, 2, 4
    .byte 1, 3, 1, 3, 1, 2, 1, 2, 4
    .byte 1, 3, 1, 3, 1, 2, 1, 2, 4
    .byte 1, 3, 1, 3, 1, 2, 1, 2, 0
`,
    solution: `    lda #1
    sta PEN
    lda #40
    sta X_LO

    ldy #0
next:
    lda commands,y
    beq done
    jsr dispatch
    iny
    bne next
done:
    brk

dispatch:
    sec
    sbc #1          ; command 1 is entry 0
    asl             ; two bytes per entry
    tax
    lda table+1,x   ; high byte first
    pha
    lda table,x     ; then the low byte
    pha
    rts             ; jumps to the routine

fwd:
    lda #20
    sta FORWARD
    rts
left:
    lda #192
    sta TURN
    rts
right:
    lda #64
    sta TURN
    rts
color:
    inc COLOR
    rts

table: .word fwd-1, left-1, right-1, color-1

commands:
    .byte 1, 3, 1, 3, 1, 2, 1, 2, 4
    .byte 1, 3, 1, 3, 1, 2, 1, 2, 4
    .byte 1, 3, 1, 3, 1, 2, 1, 2, 4
    .byte 1, 3, 1, 3, 1, 2, 1, 2, 0
`,
    matchColor: true,
    rules: [uses('PHA'), avoids('CMP'), avoids('JMP')],
    lessonId: 'subroutines',
  },
  {
    id: 'value-or-address',
    lesson: 'Address modes · Immediate or memory',
    title: 'Value or address?',
    learn: 'Tell immediate operands (#) apart from memory operands, and read values from memory.',
    description: `\`LDA #70\` loads the number 70 itself: the value is part of the instruction. \`LDA length\` loads whatever is stored at the address \`length\`.

Draw a triangle: 3 sides of 70 pixels, turning 85 after each. This time, every value has to come from the table at the end of the program. No \`#\` anywhere.

Watch out: \`LDA #length\` asks for the address of \`length\` as a value. Here the assembler stops you, because that address is bigger than a byte. If \`length\` were in zero page, the address would fit, and you'd silently load it instead of the 70 stored there.`,
    starter: `; Triangle: 3 sides of 70, turning 85 after each.
; Read every value from the table below. No "#" allowed!

    ; your code here

    brk

pen_down: .byte 1
sides:    .byte 3
length:   .byte 70
angle:    .byte 85
`,
    solution: `    lda pen_down    ; no "#": read from memory
    sta PEN
    ldx sides
loop:
    lda length
    sta FORWARD
    lda angle
    sta TURN
    dex
    bne loop
    brk

pen_down: .byte 1
sides:    .byte 3
length:   .byte 70
angle:    .byte 85
`,
    rules: [noImmediates],
    lessonId: 'address-modes',
  },
  {
    id: 'zero-page-speed',
    lesson: 'Address modes · Zero page',
    title: 'Faster in zero page',
    learn: 'Zero page addresses make instructions shorter and faster, and INC changes memory directly.',
    description: `This spiral program works, but it's too slow. Its variable \`len\` lives at $0300, so every access needs a two-byte address.

Make it run in at most 1,360 cycles. Two changes get you there:

Move \`len\` into zero page ($00–$FF). Then the assembler uses the one-byte zero page address, which saves a byte and a cycle on every access.

Replace the four instructions that add 1 to \`len\` with \`INC len\`, which adds 1 right in memory.`,
    starter: `len = $0300         ; the side length, in ordinary memory

    lda #1
    sta PEN
    sta len         ; first side: 1 pixel
loop:
    lda len
    sta FORWARD
    lda #24
    sta TURN
    lda len         ; len = len + 1
    clc
    adc #1
    sta len
    cmp #51
    bne loop        ; until len reaches 51
    brk
`,
    solution: `len = $30           ; the side length, in zero page

    lda #1
    sta PEN
    sta len
loop:
    lda len
    sta FORWARD
    lda #24
    sta TURN
    inc len         ; len = len + 1, right in memory
    lda len
    cmp #51
    bne loop
    brk
`,
    maxCycles: 1360,
    rules: [uses('INC')],
    lessonId: 'address-modes',
  },
  {
    id: 'records',
    lesson: 'Indexed · Records in a table',
    title: 'A table of shapes',
    learn: 'Use base+offset,X to read the fields of fixed-size records, and step X from record to record.',
    description: `Draw all the shapes in the \`shapes\` table: a square, a triangle, a pentagon and a hexagon.

The table is a list of records. A record is 5 bytes that describe one shape, always in the same order. Byte 0 is the number of sides. Byte 1 is the turn after each side. Byte 2 is the length of each side. Bytes 3 and 4 are the start position: x (for \`X_LO\`) and y (for \`Y_POS\`).

The records come one after the other, so the square starts at offset 0 in the table, the triangle at 5, the pentagon at 10 and the hexagon at 15. After the last record there is a single 0: a shape with 0 sides marks the end of the table.

Keep the offset of the current record in X. Each field is at a fixed distance from the start of its record, so \`shapes+n,x\` reads byte n of the current record. For example, when X is 5, \`LDA shapes+2,x\` reads byte 7 of the table: the side length of the triangle, 50.

For each record:

1. Load the number of sides with \`LDA shapes,x\`. If it is 0, branch to \`done\`. Otherwise copy it to Y with \`TAY\`: Y counts the sides that are left.
2. Move the turtle to the start: store \`shapes+3,x\` in \`X_LO\` and \`shapes+4,x\` in \`Y_POS\`. Store 0 in \`HEADING\`, so that each shape starts facing up.
3. Draw one side: store the length (\`shapes+2,x\`) in \`FORWARD\` and the turn (\`shapes+1,x\`) in \`TURN\`. Then \`DEY\`, and repeat this step until Y is 0.
4. Go to the next record: add 5 to X with \`TXA\`, \`CLC\`, \`ADC #5\`, \`TAX\`. Then jump back to \`next\`.`,
    starter: `; Each record is 5 bytes:
;   shapes+0,x  number of sides (0 ends the table)
;   shapes+1,x  turn after each side
;   shapes+2,x  side length
;   shapes+3,x  start x
;   shapes+4,x  start y

    lda #1
    sta PEN
    ldx #0          ; X = offset of the current record
next:
    ; 1. load the sides (shapes,x), stop at 0, copy to Y
    ; 2. move to x (shapes+3,x) and y (shapes+4,x), face up
    ; 3. draw the sides, counting down in Y
    ; 4. X = X + 5, and jump back to next

done:
    brk

shapes:             ; sides, turn, length, x, y
    .byte 4, 64, 40,  20, 150   ; square
    .byte 3, 85, 50,  95, 150   ; triangle
    .byte 5, 51, 35, 170, 150   ; pentagon
    .byte 6, 43, 25, 240, 150   ; hexagon
    .byte 0
`,
    solution: `    lda #1
    sta PEN
    ldx #0
next:
    lda shapes,x    ; sides
    beq done
    tay             ; Y counts the sides
    lda shapes+3,x  ; x
    sta X_LO
    lda shapes+4,x  ; y
    sta Y_POS
    lda #0
    sta HEADING
side:
    lda shapes+2,x  ; length
    sta FORWARD
    lda shapes+1,x  ; turn
    sta TURN
    dey
    bne side
    txa             ; next record: X = X + 5
    clc
    adc #5
    tax
    jmp next
done:
    brk

shapes:
    .byte 4, 64, 40,  20, 150
    .byte 3, 85, 50,  95, 150
    .byte 5, 51, 35, 170, 150
    .byte 6, 43, 25, 240, 150
    .byte 0
`,
    lessonId: 'indexed',
  },
  {
    id: 'out-of-reach',
    lesson: 'Branches · Reach',
    title: 'Out of reach',
    learn: 'Branches only reach about 128 bytes; get further with an inverted branch and JMP, or with subroutines.',
    description: `This program draws a square with a toothed edge, but it doesn't assemble. The loop body is 166 bytes long, and a branch can only jump back 128 bytes.

Fix it without changing what it draws. Two ways work:

Turn the branch around: \`BEQ\` over a \`JMP side\`, since \`JMP\` reaches any address.

Or tidy up: put one tooth into a subroutine and call it four times. Then the loop is short enough for \`BNE\` again.`,
    starter: `; A square with 4 teeth on each side.

    lda #1
    sta PEN
    ldx #4          ; 4 sides
side:
${gearSide}    dex
    bne side        ; too far back!
    brk
`,
    solution: `    lda #1
    sta PEN
    ldx #4
side:
${gearSide}    dex
    beq done        ; the opposite test, jumping forward a little
    jmp side        ; JMP reaches anywhere
done:
    brk
`,
    starterError: /range|reach/i,
    lessonId: 'branches',
  },
  {
    id: 'branch-by-hand',
    lesson: 'Branches · Relative offsets',
    title: 'A branch by hand',
    learn: 'Work out a branch offset yourself: target minus the address of the next instruction.',
    description: `The assembler normally turns \`BNE loop\` into two bytes: the opcode $D0 and an offset. The offset says how far to jump, counted from the instruction after the branch. Negative offsets, written in two's complement, jump backwards.

This square loop has its branch written as raw bytes, but the offset is still $00. Work out the right offset and fix the \`.byte\` line.

Count the bytes from \`loop\` to the end of the branch. \`LDA #\` takes 2 bytes, \`STA\` with an absolute address 3, and \`DEX\` 1.`,
    starter: `    lda #1
    sta PEN
    ldx #4
loop:
    lda #50
    sta FORWARD
    lda #64
    sta TURN
    dex
    .byte $d0, $00  ; BNE loop, but the offset is wrong
    brk
`,
    solution: `    lda #1
    sta PEN
    ldx #4
loop:
    lda #50         ; 2 bytes
    sta FORWARD     ; 3
    lda #64         ; 2
    sta TURN        ; 3
    dex             ; 1
    .byte $d0, $f3  ; BNE: 2 bytes. Back 11 + 2 = 13 bytes: -13 = $F3
    brk
`,
    maxBytes: 24,
    rules: [noBranchMnemonics],
    lessonId: 'branches',
  },
  {
    id: 'follow-pointer',
    lesson: 'Indirect · Pointers with (zp),Y',
    title: 'Follow the pointer',
    learn: 'Read data through a zero page pointer with LDA (ptr),Y, so one routine can work on any data.',
    description: `The main program draws three shapes with one routine. Before each call, it stores the address of a shape in the zero page pointer \`shape\`: \`#<square\` is the low byte of the address, \`#>square\` the high byte.

Write \`draw\`. It reads pairs of bytes (length, then turn) through the pointer, until it finds a length of 0.

\`LDA (shape),Y\` reads the byte at the address in \`shape\` plus Y. Start with Y = 0 and increase it for every byte you read.`,
    starter: `${SHAPES_MAIN}
; Draws the shape that "shape" points to:
; pairs of (length, turn), ending with a length of 0.
draw:
    ; your code here
    rts
${SHAPES_DATA}`,
    solution: `${SHAPES_MAIN}
draw:
    ldy #0
@next:
    lda (shape),y   ; length
    beq @done
    sta FORWARD
    iny
    lda (shape),y   ; turn
    sta TURN
    iny
    jmp @next
@done:
    rts
${SHAPES_DATA}`,
    rules: [usesMode('izy', 'LDA (pointer),Y')],
    lessonId: 'indirect',
  },
  {
    id: 'vector',
    lesson: 'Indirect · JMP through a vector',
    title: 'Jump through a vector',
    learn: 'Call a routine whose address is only known at run time, with JMP (vector).',
    description: `\`plan\` lists the addresses of shape routines, two bytes each, low byte first. The main loop should call them one after the other.

\`JSR\` needs a fixed address, so the trick is a vector: a two-byte variable with the address in it. Copy each address from the plan into \`vector\`, then \`JSR call\`. The routine \`call\` is a single \`JMP (vector)\`. It jumps to the address stored in \`vector\`, and the shape routine's \`RTS\` returns straight to your loop.

A high byte of 0 ends the plan.`,
    starter: `vector = $30        ; address of the routine to call: $30 low, $31 high
posx   = $32

main:
    lda #1
    sta PEN
    lda #30
    sta posx
    ldx #0          ; X = offset into the plan
next:
    ; copy the next address from plan into vector
    ; (stop if its high byte is 0)

    lda posx        ; go to (posx, 140), facing up
    sta X_LO
    lda #140
    sta Y_POS
    lda #0
    sta HEADING
    ; call the routine through the vector

    lda posx        ; next shape 60 pixels further right
    clc
    adc #60
    sta posx
    inx
    inx
    jmp next
done:
    brk

; Jumps to the routine that "vector" points to.
call:
    ; your code here
${VECTOR_ROUTINES}`,
    solution: `vector = $30
posx   = $32

main:
    lda #1
    sta PEN
    lda #30
    sta posx
    ldx #0
next:
    lda plan+1,x    ; high byte: 0 ends the plan
    beq done
    sta vector+1
    lda plan,x      ; low byte
    sta vector

    lda posx
    sta X_LO
    lda #140
    sta Y_POS
    lda #0
    sta HEADING

    ; JSR pushes a return address onto the stack, page $0100-$01FF:
    ; first the high byte, then the low byte, at $0100 + SP, and SP
    ; drops by 2. The address is that of the JSR's own last byte;
    ; RTS pulls it back, adds 1 and continues right below.
    jsr call        ; returns here after the shape's RTS

    lda posx
    clc
    adc #60
    sta posx
    inx
    inx
    jmp next
done:
    brk

; Jumps to the routine that "vector" points to.
;
; (vector) is indirect addressing: the CPU doesn't jump to $0030
; itself but reads the two bytes there ($30 low, $31 high) and jumps
; to the address they form. Only JMP has this mode; there is no
; JSR (vector), which is why this little routine exists.
;
; No RTS needed: JMP pushes nothing, so the stack still holds the
; return address from "jsr call". The shape's own RTS pops it and
; returns straight to the loop. Replacing a JSR + RTS pair with a JMP
; like this is called a tail call.
;
; NMOS bug: a pointer at the end of a page, like JMP ($02FF), reads
; its high byte from $0200 instead of $0300. $30/$31 is safe.
call:
    jmp (vector)
${VECTOR_ROUTINES}`,
    rules: [usesMode('ind', 'JMP (vector)')],
    lessonId: 'indirect',
  },
  {
    id: 'first-interrupt',
    lesson: 'Interrupts · Your first handler',
    title: 'Your first interrupt',
    learn: 'Point IRQ_VECTOR at a handler, enable the frame event and let the chip call your code 60 times a second.',
    description: `Draw a circle one step at a time: one step every frame, done by an interrupt handler. After 64 steps the circle is closed and the program stops.

The handler is already written, except for one line. The main program only waits: it watches \`frames\`, which the handler counts up, and stops when it reaches 64. What's missing is the setup that makes the chip call the handler:

1. \`SEI\`: no interrupts while you set up.
2. Store the address of \`handler\` in \`IRQ_VECTOR\`: \`#<handler\` (the low byte) in \`IRQ_VECTOR\`, \`#>handler\` (the high byte) in \`IRQ_VECTOR+1\`.
3. Write \`IRQ_FRAME\` to \`IRQ_ENABLE\`, so the frame event may interrupt.
4. \`CLI\`: interrupts are now allowed.

The handler must also tell the chip it has handled the event: write \`IRQ_FRAME\` to \`IRQ_FLAGS\` before \`RTI\`. Without that, the chip keeps asking, and the handler runs again straight after \`RTI\`.`,
    starter: `frames = $10        ; the handler counts frames here

    lda #1
    sta PEN

    ; set up the interrupt here (steps 1 to 4)

wait:
    lda frames      ; the handler adds 1 every frame
    cmp #64
    bne wait
    sei             ; no more interrupts
    brk

; Runs once per frame: one step of the circle.
handler:
    pha             ; keep A for the main program
    lda #3
    sta FORWARD
    lda #4          ; 1/64 of a full turn
    sta TURN
    inc frames
    ; acknowledge the frame event here
    pla
    rti
`,
    solution: `frames = $10

    lda #1
    sta PEN

    sei
    lda #<handler
    sta IRQ_VECTOR
    lda #>handler
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME
    sta IRQ_ENABLE
    cli

wait:
    lda frames
    cmp #64
    bne wait
    sei
    brk

handler:
    pha
    lda #3
    sta FORWARD
    lda #4
    sta TURN
    inc frames
    lda #IRQ_FRAME
    sta IRQ_FLAGS
    pla
    rti
`,
    rules: [uses('RTI'), interruptsAtLeast(64, 'Draws from the interrupt handler, once per frame.')],
    lessonId: 'interrupts',
    defaultSpeed: 4,
  },
  {
    id: 'tick-tock',
    lesson: 'Interrupts · The timer',
    title: 'Tick tock',
    learn: 'Let TIMER count down frames, and start it again in the handler for a steady beat.',
    description: `Draw the 8 ticks of a clock face, one tick every 15 frames (a quarter of a second). The handler that draws a tick is written. Make the timer call it.

\`TIMER\` counts down one step per frame. When it reaches 0, the chip flags \`IRQ_TIMER\` and the timer stops. So:

1. In the setup, enable \`IRQ_TIMER\` in \`IRQ_ENABLE\`, and start the timer: write 15 to \`TIMER\`.
2. In the handler, start the timer again with 15, and acknowledge the event: write \`IRQ_TIMER\` to \`IRQ_FLAGS\`.

The main program stops after 8 ticks. All 8 take 8 × 15 = 120 frames.`,
    starter: `ticks = $10         ; the handler counts ticks here

    sei
    lda #<handler
    sta IRQ_VECTOR
    lda #>handler
    sta IRQ_VECTOR+1
    ; enable the timer event and start the timer
    cli

wait:
    lda ticks
    cmp #8
    bne wait
    sei
    brk

; Draws one tick of the clock face, then turns to the next one.
handler:
    pha
    lda #0          ; pen up: out to the rim
    sta PEN
    lda #60
    sta FORWARD
    lda #1          ; pen down: the tick
    sta PEN
    lda #15
    sta FORWARD
    lda #0          ; pen up: back to the middle
    sta PEN
    lda #75
    sta BACK
    lda #32         ; 1/8 of a full turn
    sta TURN
    inc ticks
    ; start the timer again, and acknowledge the timer event
    pla
    rti
`,
    solution: `ticks = $10

    sei
    lda #<handler
    sta IRQ_VECTOR
    lda #>handler
    sta IRQ_VECTOR+1
    lda #IRQ_TIMER
    sta IRQ_ENABLE
    lda #15
    sta TIMER
    cli

wait:
    lda ticks
    cmp #8
    bne wait
    sei
    brk

handler:
    pha
    lda #0
    sta PEN
    lda #60
    sta FORWARD
    lda #1
    sta PEN
    lda #15
    sta FORWARD
    lda #0
    sta PEN
    lda #75
    sta BACK
    lda #32
    sta TURN
    inc ticks
    lda #15
    sta TIMER
    lda #IRQ_TIMER
    sta IRQ_FLAGS
    pla
    rti
`,
    rules: [interruptsAtLeast(8, 'Draws the ticks from the interrupt handler.'), takesFrames(120)],
    lessonId: 'interrupts',
    defaultSpeed: 4,
  },
  {
    id: 'stuck-in-handler',
    lesson: 'Interrupts · Saving registers',
    title: 'Stuck in the handler',
    learn: 'Find the two classic handler bugs: an event that is never acknowledged, and registers that are not saved.',
    description: `This program should draw a square spiral, one side per frame, for 30 frames, while the interrupt handler changes the color every frame. It has two bugs, both in the handler. Run it and read what the check says. When you've fixed the first bug, compare your drawing with the goal.

Bug 1: the handler never acknowledges the frame event. The chip keeps its flag set, so the handler runs again straight after every \`RTI\`, and the main program never gets a turn.

Bug 2: an interrupt can arrive between any two instructions of the main program. The main program keeps the side length in X, and the handler uses X too. When the handler returns, X must be back to what it was. Save every register the handler changes, and restore them before \`RTI\`: \`PHA\` saves A on the stack, and \`TXA\` + \`PHA\` saves X. Restore in reverse order: \`PLA\` + \`TAX\`, then \`PLA\`.`,
    starter: `frames = $10
color  = $11

    lda #1
    sta PEN
    sei
    lda #<handler
    sta IRQ_VECTOR
    lda #>handler
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME
    sta IRQ_ENABLE
    cli

    ldx #4          ; X = length of the next side
side:
    lda frames      ; wait for the next frame
@wait:
    cmp frames
    beq @wait
    stx FORWARD
    lda #64         ; right
    sta TURN
    inx             ; 4 pixels longer each time
    inx
    inx
    inx
    lda frames      ; 30 sides, one per frame
    cmp #30
    bne side
    sei
    brk

; Every frame: count it, and switch to the next color.
handler:
    inc frames
    ldx color
    lda colors,x
    sta COLOR
    inx
    cpx #6
    bne @keep
    ldx #0
@keep:
    stx color
    rti

colors: .byte 2, 3, 4, 5, 6, 7
`,
    solution: `frames = $10
color  = $11

    lda #1
    sta PEN
    sei
    lda #<handler
    sta IRQ_VECTOR
    lda #>handler
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME
    sta IRQ_ENABLE
    cli

    ldx #4
side:
    lda frames
@wait:
    cmp frames
    beq @wait
    stx FORWARD
    lda #64
    sta TURN
    inx
    inx
    inx
    inx
    lda frames
    cmp #30
    bne side
    sei
    brk

handler:
    pha             ; save A and X
    txa
    pha
    inc frames
    ldx color
    lda colors,x
    sta COLOR
    inx
    cpx #6
    bne @keep
    ldx #0
@keep:
    stx color
    lda #IRQ_FRAME  ; acknowledge
    sta IRQ_FLAGS
    pla             ; restore X and A, in reverse order
    tax
    pla
    rti

colors: .byte 2, 3, 4, 5, 6, 7
`,
    lessonId: 'interrupts',
    defaultSpeed: 4,
  },
  {
    id: 'two-things',
    lesson: 'Interrupts · Sharing data',
    title: 'Two things at once',
    learn: 'Let the main program calculate while the handler draws, and pass the results through a queue in memory.',
    description: `Draw a spiral whose sides are the Fibonacci numbers 1, 1, 2, 3, 5, 8 … 144: each number is the sum of the two before it. Two things happen at once. The main program calculates the 12 numbers, and the handler draws one side per frame.

The handler is written. It draws the sides it finds in \`queue\`, but only the first \`made\` of them, and counts the ones it has drawn in \`drawn\`. Write the calculation in the main program:

1. For each of the 12 numbers, call \`think\` first: it pretends to be a slow calculation and takes about two frames.
2. Store the number in \`queue,x\`, then add 1 to \`made\`.
3. Calculate the next number with \`ADC\`.

The order in step 2 matters. An interrupt can come between any two instructions. If you added to \`made\` first, the handler could draw a number that isn't in the queue yet.

Because \`think\` is slow, the handler sometimes finds nothing new and just waits for the next frame. The drawing is the same either way.`,
    starter: `queue = $40         ; the side lengths, written by the main program
made  = $10         ; how many lengths are in the queue
drawn = $11         ; how many the handler has drawn
prev  = $12         ; free for your calculation

    lda #1
    sta PEN
    sei
    lda #<handler
    sta IRQ_VECTOR
    lda #>handler
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME
    sta IRQ_ENABLE
    cli

    ; calculate the 12 numbers here

wait:
    lda drawn       ; wait until the handler has drawn all 12
    cmp #12
    bne wait
    sei
    brk

; Every frame: draw the next side, if there is one.
handler:
    pha
    txa
    pha
    ldx drawn
    cpx made        ; nothing new in the queue?
    beq @done
    lda queue,x
    sta FORWARD
    lda #64
    sta TURN
    inc drawn
@done:
    lda #IRQ_FRAME
    sta IRQ_FLAGS
    pla
    tax
    pla
    rti

; A slow calculation: takes about two frames. Keeps A and X.
think:
    pha
    tya
    pha
    lda #24
    sta $13
@outer:
    ldy #0
@inner:
    dey
    bne @inner
    dec $13
    bne @outer
    pla
    tay
    pla
    rts
`,
    solution: `queue = $40
made  = $10
drawn = $11
prev  = $12

    lda #1
    sta PEN
    sei
    lda #<handler
    sta IRQ_VECTOR
    lda #>handler
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME
    sta IRQ_ENABLE
    cli

    lda #0
    sta prev        ; the number before the first
    lda #1          ; A = the first number
    ldx #0
next:
    jsr think
    sta queue,x     ; first store the number,
    inc made        ; then let the handler have it
    tay             ; next = this + prev
    clc
    adc prev
    sty prev
    inx
    cpx #12
    bne next

wait:
    lda drawn
    cmp #12
    bne wait
    sei
    brk

handler:
    pha
    txa
    pha
    ldx drawn
    cpx made
    beq @done
    lda queue,x
    sta FORWARD
    lda #64
    sta TURN
    inc drawn
@done:
    lda #IRQ_FRAME
    sta IRQ_FLAGS
    pla
    tax
    pla
    rti

think:
    pha
    tya
    pha
    lda #24
    sta $13
@outer:
    ldy #0
@inner:
    dey
    bne @inner
    dec $13
    bne @outer
    pla
    tay
    pla
    rts
`,
    rules: [uses('ADC'), interruptsAtLeast(12, 'The handler draws the sides.')],
    lessonId: 'interrupts',
    defaultSpeed: 4,
  },
  {
    id: 'bounce',
    lesson: 'Interrupts · Several events',
    title: 'Bounce',
    learn: 'Handle two events in one handler: check IRQ_FLAGS to see which one happened.',
    description: `The turtle walks 10 pixels every frame. Make it bounce off the edges of the screen: whenever it hits one, turn it by 104 (a bit more than a third of a turn). Stop after 8 bounces.

The chip flags \`IRQ_EDGE\` when a move runs into the edge. Both events go to the same handler, so the handler has to find out which one it was called for:

1. In the setup, enable both events: write \`IRQ_FRAME | IRQ_EDGE\` to \`IRQ_ENABLE\`.
2. In the handler, read \`IRQ_FLAGS\` and test the edge bit with \`AND #IRQ_EDGE\`. If it's set, turn, add 1 to \`bounces\` and acknowledge \`IRQ_EDGE\`.
3. Do the same for the frame event: walk only if \`IRQ_FRAME\` is flagged, and acknowledge only that flag.

Both events can be flagged at once. Acknowledge each one only when you've handled it: if you cleared both flags after walking, you'd lose a bounce.`,
    starter: `bounces = $10

    lda #1
    sta PEN
    lda #20         ; set off at an angle
    sta TURN
    sei
    lda #<handler
    sta IRQ_VECTOR
    lda #>handler
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME  ; enable the edge event too
    sta IRQ_ENABLE
    cli

wait:
    lda bounces
    cmp #8
    bne wait
    sei
    brk

handler:
    pha
    ; if the edge event is flagged: turn by 104, count the bounce, acknowledge it

    ; walk 10 pixels (only if the frame event is flagged)
    lda #10
    sta FORWARD
    lda #IRQ_FRAME
    sta IRQ_FLAGS
    pla
    rti
`,
    solution: `bounces = $10

    lda #1
    sta PEN
    lda #20
    sta TURN
    sei
    lda #<handler
    sta IRQ_VECTOR
    lda #>handler
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME | IRQ_EDGE
    sta IRQ_ENABLE
    cli

wait:
    lda bounces
    cmp #8
    bne wait
    sei
    brk

handler:
    pha
    lda IRQ_FLAGS
    and #IRQ_EDGE
    beq @frame
    lda #104        ; bounce
    sta TURN
    inc bounces
    lda #IRQ_EDGE
    sta IRQ_FLAGS
@frame:
    lda IRQ_FLAGS
    and #IRQ_FRAME
    beq @done
    lda #10         ; walk
    sta FORWARD
    lda #IRQ_FRAME
    sta IRQ_FLAGS
@done:
    pla
    rti
`,
    rules: [uses('AND')],
    lessonId: 'interrupts',
    defaultSpeed: 4,
  },
  {
    id: 'pass-it-on',
    lesson: 'Interrupts · Chaining handlers',
    title: 'Pass it on',
    learn: 'Put your handler in front of one that is already installed, and pass each interrupt on with JMP (vector).',
    description: `The "system" at the bottom of the program has already installed an interrupt handler: it draws a circle, one step per frame, and counts the frames. Don't change it. Add your own handler in front of it, so the circle comes out dashed: pen down for 4 frames, up for 4 frames.

\`my_handler\` sets the pen. Your job is to put it in the chain:

1. After \`jsr system_setup\`, copy the address in \`IRQ_VECTOR\` (both bytes) to \`old_vector\`. That's where the system's handler is.
2. Store the address of \`my_handler\` in \`IRQ_VECTOR\`. Do steps 1 and 2 between \`SEI\` and \`CLI\`: the interrupts are already running.
3. End \`my_handler\` with \`JMP (old_vector)\`. The system's handler then runs as if it had been called directly, and its \`RTI\` returns to the main program.

\`my_handler\` must leave the registers as it found them before it jumps on, because the system's handler saves them itself.

Real operating systems work like this: on the Commodore 64, programs hook into the system's interrupt by changing the vector at $0314 and jumping to the old address when they're done.`,
    starter: `frames     = $10    ; counted by the system's handler
old_vector = $12    ; two bytes: the system's handler

    jsr system_setup ; the system installs its handler

    ; put my_handler in front of the system's handler here

wait:
    lda frames
    cmp #64
    bne wait
    sei
    brk

; Pen down for 4 frames, up for 4 frames. Then on to the system's handler.
my_handler:
    pha
    lda frames
    and #4          ; 0 or 4: pen up or down
    sta PEN
    pla
    ; pass the interrupt on here

; ---- The system: don't change anything below ----

system_setup:
    sei
    lda #<system_handler
    sta IRQ_VECTOR
    lda #>system_handler
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME
    sta IRQ_ENABLE
    cli
    rts

system_handler:
    pha
    lda #3
    sta FORWARD
    lda #4
    sta TURN
    inc frames
    lda #IRQ_FRAME
    sta IRQ_FLAGS
    pla
    rti
`,
    solution: `frames     = $10
old_vector = $12

    jsr system_setup

    sei
    lda IRQ_VECTOR  ; remember the system's handler
    sta old_vector
    lda IRQ_VECTOR+1
    sta old_vector+1
    lda #<my_handler
    sta IRQ_VECTOR
    lda #>my_handler
    sta IRQ_VECTOR+1
    cli

wait:
    lda frames
    cmp #64
    bne wait
    sei
    brk

my_handler:
    pha
    lda frames
    and #4
    sta PEN
    pla
    jmp (old_vector)

system_setup:
    sei
    lda #<system_handler
    sta IRQ_VECTOR
    lda #>system_handler
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME
    sta IRQ_ENABLE
    cli
    rts

system_handler:
    pha
    lda #3
    sta FORWARD
    lda #4
    sta TURN
    inc frames
    lda #IRQ_FRAME
    sta IRQ_FLAGS
    pla
    rti
`,
    rules: [usesMode('ind', 'JMP (old_vector)'), interruptsAtLeast(64, 'Runs once per frame.')],
    lessonId: 'interrupts',
    defaultSpeed: 4,
  },
  {
    id: 'panic-button',
    lesson: 'Interrupts · NMI',
    title: 'Panic button',
    learn: 'Free play: stop a runaway program with the NMI, which SEI can’t block.',
    description: `No goal here: this one is about a key, and the checker can't press keys. Try it yourself.

The program below has turned interrupts off with \`SEI\` and draws forever. No IRQ can stop it now. But the NMI can: in this playground, the Esc key raises one, and the CPU jumps through \`NMI_VECTOR\` ($FFFA) whatever the I flag says.

1. Store the address of \`panic\` in \`NMI_VECTOR\` and \`NMI_VECTOR+1\`.
2. Write \`panic\`: lift the pen, move the turtle back to the middle (\`X_LO\` = 160, \`Y_POS\` = 100) and stop with \`BRK\`.

Run it, click the screen and press Esc. Then try pressing Esc before you set the vector: the playground tells you the vector is empty.`,
    starter: `    lda #1
    sta PEN
    sei             ; interrupts off: no IRQ can stop this now

    ; set NMI_VECTOR to panic here

spin:
    lda #100
    sta FORWARD
    lda #98         ; almost a right angle: the lines slowly turn
    sta TURN
    inc COLOR
    jmp spin

; Runs when you press Esc.
panic:
    ; lift the pen, go back to the middle, stop
`,
    lessonId: 'interrupts',
    defaultSpeed: 3,
  },
  {
    id: 'sandbox',
    lesson: 'Reading input',
    title: 'Sandbox: steer the turtle',
    learn: 'Free play: read the keyboard, wait for frames and steer the turtle.',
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

  // --- Pixel Chip -----------------------------------------------------------

  {
    id: 'pixel-sprite',
    chip: 'pixel',
    lessonId: 'pixel-chip',
    lesson: 'Pixel Chip · Sprites',
    title: 'A first sprite',
    learn: 'Draw a sprite on the Pixel Chip: point it at its data, place it and draw it.',
    description: `This exercise runs on a different chip: the Pixel Chip, a 64×32 screen for small games. It draws sprites: pictures 8 pixels wide, one byte per row, where a 1 bit is a lit pixel.

The table \`ship\` holds a sprite of 5 rows. Draw it at x = 28, y = 13:

1. Store the position in \`SPR_X\` and \`SPR_Y\`.
2. Store the address of the data in \`SPR_LO\` and \`SPR_HI\`: \`#<ship\` is its low byte and \`#>ship\` its high byte.
3. Store the number of rows, 5, in \`DRAW\`. That draws the sprite.`,
    starter: `    ; 1. position: x = 28, y = 13
    ; 2. address of the sprite data
    ; 3. draw 5 rows
    brk

ship:
    .byte %00011000
    .byte %00111100
    .byte %01111110
    .byte %11111111
    .byte %00100100
`,
    solution: `    lda #28
    sta SPR_X
    lda #13
    sta SPR_Y
    lda #<ship
    sta SPR_LO
    lda #>ship
    sta SPR_HI
    lda #5
    sta DRAW
    brk

ship:
    .byte %00011000
    .byte %00111100
    .byte %01111110
    .byte %11111111
    .byte %00100100
`,
  },
  {
    id: 'pixel-hex',
    chip: 'pixel',
    lessonId: 'pixel-chip',
    lesson: 'Pixel Chip · The font',
    title: 'Show the score',
    learn: 'Split a BCD score into its two decimal digits and draw them with the built-in font.',
    description: `Games show a score. The Pixel Chip has a font for the digits: store a digit in \`FONT\`, and the sprite address points at its picture, 5 rows high. Then draw it like any sprite.

The score is in BCD: each half of the byte is one decimal digit, so \`$36\` means 36. Show it as two digits: the left digit at x = 2, the right digit at x = 7, both at y = 2.

Four \`LSR\` move the high 4 bits, the left digit, down into the low 4 bits. \`AND #$0F\` keeps only the low 4 bits, the right digit.`,
    starter: `    lda #2
    sta SPR_Y
    ; the left digit of score at x = 2
    ; the right digit of score at x = 7
    brk

score:
    .byte $36       ; 36 in BCD
`,
    solution: `    lda #2
    sta SPR_Y

    lda #2
    sta SPR_X
    lda score
    lsr
    lsr
    lsr
    lsr             ; the left digit
    sta FONT
    lda #5
    sta DRAW

    lda #7
    sta SPR_X
    lda score
    and #$0F        ; the right digit
    sta FONT
    lda #5
    sta DRAW
    brk

score:
    .byte $36       ; 36 in BCD
`,
    rules: [uses('LSR'), uses('AND')],
  },
  {
    id: 'pixel-score-update',
    chip: 'pixel',
    lessonId: 'pixel-chip',
    lesson: 'Pixel Chip · Changing the score',
    title: 'Update the score',
    learn: 'Change a number on the screen: erase it with XOR, add in decimal mode, and draw it again.',
    description: `The score 39 is on the screen. The player scores a point: make it show 40.

\`draw_score\` draws with XOR, like every sprite. Drawing the new score over the old one would mix the two, so:

1. Call \`draw_score\` once more while \`score\` still holds 39. That erases it.
2. Add 1 to \`score\` in decimal mode.
3. Call \`draw_score\` again to draw the new score.`,
    starter: `score = $10         ; in BCD: $39 means 39

    lda #$39
    sta score
    jsr draw_score  ; the score is on the screen

    ; erase the score, add 1 in decimal, and draw it again

    brk

; Draw score as two digits at (2, 2). It draws with XOR:
; drawing the same score a second time erases it.
draw_score:
    lda #2
    sta SPR_X
    sta SPR_Y
    lda score
    lsr
    lsr
    lsr
    lsr             ; the left digit
    sta FONT
    lda #5
    sta DRAW
    lda #7
    sta SPR_X
    lda score
    and #$0F        ; the right digit
    sta FONT
    lda #5
    sta DRAW
    rts
`,
    solution: `score = $10         ; in BCD: $39 means 39

    lda #$39
    sta score
    jsr draw_score  ; the score is on the screen

    jsr draw_score  ; draw the old score again: erases it
    sed             ; decimal mode on
    lda score
    clc
    adc #1
    sta score
    cld             ; and off again
    jsr draw_score  ; draw the new score
    brk

; Draw score as two digits at (2, 2). It draws with XOR:
; drawing the same score a second time erases it.
draw_score:
    lda #2
    sta SPR_X
    sta SPR_Y
    lda score
    lsr
    lsr
    lsr
    lsr             ; the left digit
    sta FONT
    lda #5
    sta DRAW
    lda #7
    sta SPR_X
    lda score
    and #$0F        ; the right digit
    sta FONT
    lda #5
    sta DRAW
    rts
`,
    rules: [uses('ADC'), decimalModeOff],
  },
  {
    id: 'pixel-paddle',
    chip: 'pixel',
    lessonId: 'pixel-chip',
    lesson: 'Pixel Chip · The keypad',
    title: 'Move with the keypad',
    learn: 'Read the keys held, and move a sprite by erasing it and drawing it again with XOR.',
    frames: 120,
    input: [
      { frame: 10, key: 6, down: true },
      { frame: 40, key: 6, down: false },
      { frame: 60, key: 4, down: true },
      { frame: 70, key: 4, down: false },
    ],
    description: `\`DRAW\` combines the sprite with the screen using XOR: drawing a sprite a second time at the same place erases it. So to move a sprite, draw it again where it is, change the position, and draw it once more.

\`KEYS_LO\` shows which of the keys 0–7 are held: bit 4 is key 4 (← on your keyboard) and bit 6 is key 6 (→).

Once per frame, move the paddle one pixel to the left while key 4 is held, and one pixel to the right while key 6 is held. Keep it on the screen: x stays between 0 and 56.

This program never stops. The check runs it for 120 frames (2 seconds) while it holds → for half a second, then ← for a sixth of a second, and compares the screen.`,
    starter: `px = $10            ; the paddle's x position

    lda #30
    sta SPR_Y
    lda #<paddle
    sta SPR_LO
    lda #>paddle
    sta SPR_HI
    lda #28
    sta px
    jsr draw

loop:
    lda FRAME       ; wait for the next frame
@wait:
    cmp FRAME
    beq @wait

    ; key 4 held and px > 0: erase, px - 1, draw
    ; key 6 held and px < 56: erase, px + 1, draw
    jmp loop

; Draw the paddle at px (or erase it, if it is there).
draw:
    lda px
    sta SPR_X
    lda #1
    sta DRAW
    rts

paddle:
    .byte %11111111
`,
    solution: `px = $10            ; the paddle's x position

    lda #30
    sta SPR_Y
    lda #<paddle
    sta SPR_LO
    lda #>paddle
    sta SPR_HI
    lda #28
    sta px
    jsr draw

loop:
    lda FRAME       ; wait for the next frame
@wait:
    cmp FRAME
    beq @wait

    lda KEYS_LO
    and #%00010000  ; key 4 held?
    beq @right
    lda px
    beq @right      ; already at the left edge
    jsr draw        ; erase
    dec px
    jsr draw
@right:
    lda KEYS_LO
    and #%01000000  ; key 6 held?
    beq loop
    lda px
    cmp #56
    beq loop        ; already at the right edge
    jsr draw        ; erase
    inc px
    jsr draw
    jmp loop

; Draw the paddle at px (or erase it, if it is there).
draw:
    lda px
    sta SPR_X
    lda #1
    sta DRAW
    rts

paddle:
    .byte %11111111
`,
    defaultSpeed: 4,
  },
  {
    id: 'pixel-jump',
    chip: 'pixel',
    lessonId: 'pixel-chip',
    lesson: 'Pixel Chip · State machines',
    title: 'Jump!',
    learn: 'Split a game character into states, one routine each, and pick the routine with a jump table.',
    frames: 90,
    input: [
      { frame: 5, key: 6, down: true },
      { frame: 15, key: 6, down: false },
      { frame: 20, key: 5, down: true },
      { frame: 22, key: 5, down: false },
      { frame: 25, key: 4, down: true },
      { frame: 30, key: 5, down: true },
      { frame: 31, key: 5, down: false },
      { frame: 35, key: 4, down: false },
      { frame: 60, key: 4, down: true },
      { frame: 64, key: 4, down: false },
      { frame: 70, key: 5, down: true },
      { frame: 71, key: 5, down: false },
    ],
    description: `The little man can be in one of three states: standing, rising or falling. Each state has its own routine, and \`state\` says which one runs this frame. \`run_state\` picks it from the table \`states\` with the \`RTS\` trick from the jump table exercise. The state number starts at 0 here, so there's nothing to subtract.

Each routine does one frame of its state and decides whether to switch, by storing a new number in \`state\`:

- \`stand\` walks with ← and →, and starts a jump when space (key 5) is pressed: \`state\` = \`RISE\`.
- \`rise\` moves up one pixel per frame. At \`TOP\` it switches to \`FALL\`.
- \`fall\` is yours: move down one pixel per frame, erasing and drawing like \`rise\` does. At \`GROUND\`, switch back to \`STAND\`.

Notice what you get for free: you can't walk or jump again in the air, because only \`stand\` reads those keys.

The check runs 90 frames: → for 10 frames, a jump, ← and space again while in the air (ignored), then ← for 4 frames after landing and a second jump.`,
    starter: `STAND  = 0          ; the states
RISE   = 1
FALL   = 2
GROUND = 26         ; y when standing (rows 26-29)
TOP    = 12         ; y at the top of a jump

px     = $10
py     = $11
state  = $12

    lda #$FF        ; the floor: row 30
    ldx #7
@floor:
    sta SCREEN+30*8,x
    dex
    bpl @floor

    lda #<man
    sta SPR_LO
    lda #>man
    sta SPR_HI
    lda #20
    sta px
    lda #GROUND
    sta py
    lda #STAND
    sta state
    jsr draw

loop:
    lda FRAME       ; wait for the next frame
@wait:
    cmp FRAME
    beq @wait
    jsr run_state
    jmp loop

; Run one frame of the current state.
run_state:
    lda state
    asl             ; 2 bytes per entry
    tax
    lda states+1,x  ; high byte first
    pha
    lda states,x
    pha
    rts             ; "returns" into the state's routine

states: .word stand-1, rise-1, fall-1

stand:
    lda KEYS_LO
    and #%00100000  ; key 5 (space): jump
    beq @left
    lda #RISE
    sta state
    rts
@left:
    lda KEYS_LO
    and #%00010000  ; key 4: left
    beq @right
    lda px
    beq @right
    jsr draw
    dec px
    jsr draw
@right:
    lda KEYS_LO
    and #%01000000  ; key 6: right
    beq @done
    lda px
    cmp #60
    beq @done
    jsr draw
    inc px
    jsr draw
@done:
    rts

rise:
    jsr draw        ; erase
    dec py
    jsr draw
    lda py
    cmp #TOP
    bne @done
    lda #FALL       ; at the top: fall from the next frame on
    sta state
@done:
    rts

fall:
    ; your code here
    rts

; Draw the man at px, py (or erase him, if he is there).
draw:
    lda px
    sta SPR_X
    lda py
    sta SPR_Y
    lda #4
    sta DRAW
    rts

man:
    .byte %01100000
    .byte %11110000
    .byte %01100000
    .byte %10010000
`,
    solution: `STAND  = 0
RISE   = 1
FALL   = 2
GROUND = 26
TOP    = 12

px     = $10
py     = $11
state  = $12

    lda #$FF
    ldx #7
@floor:
    sta SCREEN+30*8,x
    dex
    bpl @floor

    lda #<man
    sta SPR_LO
    lda #>man
    sta SPR_HI
    lda #20
    sta px
    lda #GROUND
    sta py
    lda #STAND
    sta state
    jsr draw

loop:
    lda FRAME
@wait:
    cmp FRAME
    beq @wait
    jsr run_state
    jmp loop

run_state:
    lda state
    asl
    tax
    lda states+1,x
    pha
    lda states,x
    pha
    rts

states: .word stand-1, rise-1, fall-1

stand:
    lda KEYS_LO
    and #%00100000
    beq @left
    lda #RISE
    sta state
    rts
@left:
    lda KEYS_LO
    and #%00010000
    beq @right
    lda px
    beq @right
    jsr draw
    dec px
    jsr draw
@right:
    lda KEYS_LO
    and #%01000000
    beq @done
    lda px
    cmp #60
    beq @done
    jsr draw
    inc px
    jsr draw
@done:
    rts

rise:
    jsr draw
    dec py
    jsr draw
    lda py
    cmp #TOP
    bne @done
    lda #FALL
    sta state
@done:
    rts

fall:
    jsr draw        ; erase
    inc py
    jsr draw
    lda py
    cmp #GROUND
    bne @done
    lda #STAND      ; landed: stand from the next frame on
    sta state
@done:
    rts

draw:
    lda px
    sta SPR_X
    lda py
    sta SPR_Y
    lda #4
    sta DRAW
    rts

man:
    .byte %01100000
    .byte %11110000
    .byte %01100000
    .byte %10010000
`,
    defaultSpeed: 4,
  },
  {
    id: 'pixel-rain',
    chip: 'pixel',
    lessonId: 'pixel-chip',
    lesson: 'Pixel Chip · State machines',
    title: 'Rain',
    learn: 'Keep many objects in tables, each with its own state, and dispatch on the state without losing X.',
    frames: 150,
    description: `Eight raindrops, each a small state machine of its own. Their data is in tables, one byte per drop: \`obj_state\`, \`obj_x\`, \`obj_y\` and \`obj_t\` (a timer). Drop number X has its state in \`obj_state,x\`, its x in \`obj_x,x\`, and so on.

The states:

- \`EMPTY\`: a free slot. Nothing to do.
- \`WAIT\`: count \`obj_t\` down, then start falling from the top.
- \`DROP\`: fall one pixel per frame. At the bottom, become a splash.
- \`SPLASH\`: show the splash for a few frames, then wait again.

Every frame, \`update\` goes through the drops with X and calls \`run_obj\` for each. Write \`run_obj\`: jump to the routine for the state of drop X, through the table \`handlers\`.

The catch: the routines need X to stay the drop's number, because they use \`obj_y,x\` and the others. So you can't use X for the table this time. Use Y: \`TAY\`, then \`handlers,y\`.

The check runs 150 frames and compares the screen.`,
    starter: `EMPTY  = 0          ; the states
WAIT   = 1
DROP   = 2
SPLASH = 3
BOTTOM = 29         ; a drop at this y has landed

    lda #$FF        ; the ground: row 31
    ldx #7
@ground:
    sta SCREEN+31*8,x
    dex
    bpl @ground

loop:
    lda FRAME       ; wait for the next frame
@wait:
    cmp FRAME
    beq @wait
    jsr update
    jmp loop

; Run one frame of every drop.
update:
    ldx #7
@next:
    jsr run_obj
    dex
    bpl @next
    rts

; Jump to the routine for the state of drop X. Keep X!
run_obj:
    ; your code here
    rts

handlers: .word o_empty-1, o_wait-1, o_drop-1, o_splash-1

; The routines. Each gets the drop's number in X and keeps it.
o_empty:
    rts

o_wait:
    dec obj_t,x
    bne @done
    lda #0          ; start at the top
    sta obj_y,x
    lda #DROP
    sta obj_state,x
    jmp draw_drop   ; JSR + RTS in one
@done:
    rts

o_drop:
    jsr draw_drop   ; erase
    inc obj_y,x
    lda obj_y,x
    cmp #BOTTOM
    beq @land
    jmp draw_drop
@land:
    lda #SPLASH
    sta obj_state,x
    lda #8          ; splash for 8 frames
    sta obj_t,x
    jmp draw_splash

o_splash:
    dec obj_t,x
    bne @done
    jsr draw_splash ; erase
    lda #WAIT
    sta obj_state,x
    lda #12         ; wait 12 frames for the next drop
    sta obj_t,x
@done:
    rts

draw_drop:
    lda obj_x,x
    sta SPR_X
    lda obj_y,x
    sta SPR_Y
    lda #<drop
    sta SPR_LO
    lda #>drop
    sta SPR_HI
    lda #2
    sta DRAW
    rts

draw_splash:
    lda obj_x,x
    sec
    sbc #2          ; the splash is centred under the drop
    sta SPR_X
    lda #BOTTOM
    sta SPR_Y
    lda #<splash
    sta SPR_LO
    lda #>splash
    sta SPR_HI
    lda #2
    sta DRAW
    rts

drop:
    .byte %10000000
    .byte %10000000
splash:
    .byte %01010000
    .byte %10001000

obj_state: .byte WAIT, WAIT, WAIT, EMPTY, WAIT, WAIT, EMPTY, WAIT
obj_x:     .byte 4, 12, 20, 28, 36, 44, 52, 60
obj_y:     .byte 0, 0, 0, 0, 0, 0, 0, 0
obj_t:     .byte 1, 19, 7, 1, 27, 13, 1, 4
`,
    solution: `EMPTY  = 0
WAIT   = 1
DROP   = 2
SPLASH = 3
BOTTOM = 29

    lda #$FF
    ldx #7
@ground:
    sta SCREEN+31*8,x
    dex
    bpl @ground

loop:
    lda FRAME
@wait:
    cmp FRAME
    beq @wait
    jsr update
    jmp loop

update:
    ldx #7
@next:
    jsr run_obj
    dex
    bpl @next
    rts

run_obj:
    lda obj_state,x
    asl             ; 2 bytes per entry
    tay             ; Y for the table: X stays the drop's number
    lda handlers+1,y
    pha
    lda handlers,y
    pha
    rts

handlers: .word o_empty-1, o_wait-1, o_drop-1, o_splash-1

o_empty:
    rts

o_wait:
    dec obj_t,x
    bne @done
    lda #0
    sta obj_y,x
    lda #DROP
    sta obj_state,x
    jmp draw_drop
@done:
    rts

o_drop:
    jsr draw_drop
    inc obj_y,x
    lda obj_y,x
    cmp #BOTTOM
    beq @land
    jmp draw_drop
@land:
    lda #SPLASH
    sta obj_state,x
    lda #8
    sta obj_t,x
    jmp draw_splash

o_splash:
    dec obj_t,x
    bne @done
    jsr draw_splash
    lda #WAIT
    sta obj_state,x
    lda #12
    sta obj_t,x
@done:
    rts

draw_drop:
    lda obj_x,x
    sta SPR_X
    lda obj_y,x
    sta SPR_Y
    lda #<drop
    sta SPR_LO
    lda #>drop
    sta SPR_HI
    lda #2
    sta DRAW
    rts

draw_splash:
    lda obj_x,x
    sec
    sbc #2
    sta SPR_X
    lda #BOTTOM
    sta SPR_Y
    lda #<splash
    sta SPR_LO
    lda #>splash
    sta SPR_HI
    lda #2
    sta DRAW
    rts

drop:
    .byte %10000000
    .byte %10000000
splash:
    .byte %01010000
    .byte %10001000

obj_state: .byte WAIT, WAIT, WAIT, EMPTY, WAIT, WAIT, EMPTY, WAIT
obj_x:     .byte 4, 12, 20, 28, 36, 44, 52, 60
obj_y:     .byte 0, 0, 0, 0, 0, 0, 0, 0
obj_t:     .byte 1, 19, 7, 1, 27, 13, 1, 4
`,
    rules: [uses('PHA'), uses('TAY')],
    defaultSpeed: 4,
  },
  {
    id: 'pixel-game',
    chip: 'pixel',
    lessonId: 'pixel-chip',
    lesson: 'Pixel Chip · A game',
    title: 'Sandbox: catch the blocks',
    learn: 'Free play: a small game with sprites, collisions, the keypad, the font, the timers and sound.',
    description: `No goal here: play, read the code and change it! Click the screen and catch the falling blocks with ← and →. Each catch scores a point and beeps; every 5 points the blocks fall faster. Miss 3 and the game is over: press space to play again.

It uses everything on the Pixel Chip: the block is caught when drawing it turns a paddle pixel off (\`COLLIDE\`), \`DELAY\` paces the fall, \`SOUND\` beeps, \`RANDOM\` picks where the next block starts, and the score and lives are drawn with \`FONT\`.

Ideas: a wider paddle, two blocks at once, a high score, or a block that moves sideways.`,
    starter: `PADDLE_Y = 30       ; the row of the paddle
LAST_ROW = 29       ; the block's lowest position (3 rows: 29-31)

px     = $10        ; paddle x, 0-56
bx     = $11        ; block x
by     = $12        ; block y
score  = $13        ; in BCD: $25 means 25
lives  = $14
speed  = $15        ; frames per step of the falling block

start:
    sta CLS
    lda #0
    sta score
    lda #3
    sta lives
    lda #6
    sta speed
    lda #28
    sta px
    jsr draw_paddle
    jsr draw_score
    jsr draw_lives
    jsr new_block

loop:
    lda FRAME           ; wait for the next frame
@wait:
    cmp FRAME
    beq @wait

    jsr move_paddle
    lda DELAY           ; time for the block to fall?
    bne loop
    lda speed
    sta DELAY

    jsr draw_block      ; erase it
    inc by
    jsr draw_block      ; and draw it one row lower
    lda COLLIDE         ; did it hit the paddle?
    bne caught
    lda by
    cmp #LAST_ROW
    beq missed
    jmp loop

caught:
    jsr draw_block      ; erase the block; the paddle shows again
    jsr draw_score      ; erase the old score (XOR)
    sed                 ; the score is BCD: add in decimal
    lda score
    clc
    adc #1              ; INC would ignore decimal mode
    sta score
    cld
    jsr draw_score      ; draw the new one
    lda #4
    sta SOUND           ; a short beep
    lda score
    and #$0F            ; the right digit: every 5 points,
    beq @faster         ; when it is 0
    cmp #5              ; or 5
    bne @same
@faster:
    lda speed
    cmp #2
    beq @same
    dec speed           ; fall faster
@same:
    jsr new_block
    jmp loop

missed:
    jsr draw_block      ; erase the block
    lda #20
    sta SOUND           ; a long beep
    jsr draw_lives      ; erase the old number
    dec lives
    jsr draw_lives      ; draw the new one
    lda lives
    beq game_over
    jsr new_block
    jmp loop

game_over:
    lda KEY             ; forget keys pressed during the game
@wait:
    lda KEY             ; $80 + the key, 0 = none
    cmp #$85            ; key 5 (space)
    bne @wait
    jmp start

; A new block at a random x (0-60), near the top.
new_block:
    lda RANDOM
    and #63
    cmp #61
    bcs new_block
    sta bx
    lda #7
    sta by
    jsr draw_block
    lda speed
    sta DELAY
    rts

; Move the paddle one pixel while key 4 or key 6 is held.
move_paddle:
    lda KEYS_LO
    and #%00010000      ; key 4 (left)
    beq @right
    lda px
    beq @right
    jsr draw_paddle
    dec px
    jsr draw_paddle
@right:
    lda KEYS_LO
    and #%01000000      ; key 6 (right)
    beq @done
    lda px
    cmp #56
    beq @done
    jsr draw_paddle
    inc px
    jsr draw_paddle
@done:
    rts

draw_paddle:
    lda px
    sta SPR_X
    lda #PADDLE_Y
    sta SPR_Y
    lda #<paddle
    sta SPR_LO
    lda #>paddle
    sta SPR_HI
    lda #1
    sta DRAW
    rts

draw_block:
    lda bx
    sta SPR_X
    lda by
    sta SPR_Y
    lda #<block
    sta SPR_LO
    lda #>block
    sta SPR_HI
    lda #3
    sta DRAW
    rts

; The score as two decimal digits, top left. It is BCD: one digit in each half.
draw_score:
    lda #1
    sta SPR_X
    sta SPR_Y
    lda score
    lsr
    lsr
    lsr
    lsr
    sta FONT
    lda #5
    sta DRAW
    lda #6
    sta SPR_X
    lda score
    and #$0F
    sta FONT
    lda #5
    sta DRAW
    rts

; The lives left, top right.
draw_lives:
    lda #59
    sta SPR_X
    lda #1
    sta SPR_Y
    lda lives
    sta FONT
    lda #5
    sta DRAW
    rts

paddle:
    .byte %11111111
block:
    .byte %11110000
    .byte %11110000
    .byte %11110000
`,
    defaultSpeed: 4,
  },
  {
    id: 'frame-interrupt',
    chip: 'pixel',
    lessonId: 'frame-loop',
    lesson: 'Game engine · The frame loop',
    title: 'A game in the interrupt',
    learn: 'Run a whole game frame in the frame interrupt, while the main program does nothing at all.',
    frames: 100,
    description: `Here the main program sets everything up, points \`IRQ_VECTOR\` at \`frame\`, enables \`IRQ_FRAME\`, and then does nothing but \`JMP idle\`. The game itself runs in the handler, once per frame, like on many consoles.

The handler already moves the ball left and right: it adds \`dx\` to \`bx\` and turns \`dx\` around (from 1 to −1 or back) at the edges. Two things are missing:

- Do the same for \`by\` and \`dy\`. The ball is 4 pixels high, so its edges are y = 0 and y = 28.
- Acknowledge the frame event before \`RTI\`, or the handler runs again straight away.

The handler doesn't save A: \`idle\` doesn't use it, so there's nothing to protect. The check runs 100 frames and compares where the ball is.`,
    starter: `bx = $10            ; ball position
by = $11
dx = $12            ; ball speed: 1 or -1 ($FF)
dy = $13

    lda #<ball
    sta SPR_LO
    lda #>ball
    sta SPR_HI
    lda #5
    sta bx
    lda #3
    sta by
    lda #1
    sta dx
    sta dy
    jsr draw

    sei
    lda #<frame
    sta IRQ_VECTOR
    lda #>frame
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME
    sta IRQ_ENABLE
    cli
idle:
    jmp idle        ; the game runs in the handler

; One frame of the game.
frame:
    jsr draw        ; erase
    lda bx          ; bx += dx
    clc
    adc dx
    sta bx
    beq @flip_x     ; at the left edge
    cmp #60         ; or the right edge (the ball is 4 wide)?
    bne @y
@flip_x:
    lda #0          ; dx = 0 - dx
    sec
    sbc dx
    sta dx
@y:
    ; your code: the same for by and dy, edges 0 and 28

    jsr draw
    ; your code: acknowledge the frame event
    rti

draw:
    lda bx
    sta SPR_X
    lda by
    sta SPR_Y
    lda #4
    sta DRAW
    rts

ball:
    .byte %01100000
    .byte %11110000
    .byte %11110000
    .byte %01100000
`,
    solution: `bx = $10
by = $11
dx = $12
dy = $13

    lda #<ball
    sta SPR_LO
    lda #>ball
    sta SPR_HI
    lda #5
    sta bx
    lda #3
    sta by
    lda #1
    sta dx
    sta dy
    jsr draw

    sei
    lda #<frame
    sta IRQ_VECTOR
    lda #>frame
    sta IRQ_VECTOR+1
    lda #IRQ_FRAME
    sta IRQ_ENABLE
    cli
idle:
    jmp idle

frame:
    jsr draw
    lda bx
    clc
    adc dx
    sta bx
    beq @flip_x
    cmp #60
    bne @y
@flip_x:
    lda #0
    sec
    sbc dx
    sta dx
@y:
    lda by          ; by += dy
    clc
    adc dy
    sta by
    beq @flip_y     ; at the top
    cmp #28         ; or the bottom?
    bne @draw
@flip_y:
    lda #0          ; dy = 0 - dy
    sec
    sbc dy
    sta dy
@draw:
    jsr draw
    lda #IRQ_FRAME  ; acknowledge
    sta IRQ_FLAGS
    rti

draw:
    lda bx
    sta SPR_X
    lda by
    sta SPR_Y
    lda #4
    sta DRAW
    rts

ball:
    .byte %01100000
    .byte %11110000
    .byte %11110000
    .byte %01100000
`,
    defaultSpeed: 4,
  },
  {
    id: 'new-presses',
    chip: 'pixel',
    lessonId: 'frame-loop',
    lesson: 'Game engine · The frame loop',
    title: 'Once per press',
    learn: 'Find the keys pressed in this frame, as opposed to held, with EOR and AND.',
    frames: 70,
    input: [
      { frame: 10, key: 6, down: true },
      { frame: 30, key: 6, down: false },
      { frame: 35, key: 2, down: true },
      { frame: 36, key: 2, down: false },
      { frame: 40, key: 2, down: true },
      { frame: 41, key: 2, down: false },
      { frame: 45, key: 6, down: true },
      { frame: 45, key: 2, down: true },
      { frame: 50, key: 6, down: false },
      { frame: 50, key: 2, down: false },
      { frame: 55, key: 6, down: true },
      { frame: 56, key: 6, down: false },
      { frame: 58, key: 6, down: true },
      { frame: 59, key: 6, down: false },
    ],
    description: `The pen moves 2 pixels with → (key 6) and 2 pixels up with ↑ (key 2), and lights a pixel wherever it stops. Right now it reacts to \`KEYS_LO\` directly, so it moves every frame while a key is held. Make it move once per press instead.

Each frame, compare the keys with the ones of the last frame. A key was pressed in this frame if its bit is 1 now and was 0 before. \`EOR\` of the two finds the bits that changed, and \`AND\` with the keys now keeps those that went down. Store the result in \`new\`, and remember the keys in \`old\` for the next frame.

Don't use \`KEY\`: it only holds one key. The check presses → and ↑ in the same frame once, and expects both steps.

The check runs 70 frames: → held for a third of a second (one step), ↑ twice, → and ↑ together, then → twice.`,
    starter: `px   = $10          ; the pen
py   = $11
keys = $12          ; the keys held in this frame
old  = $13          ; the keys held in the last frame
new  = $14          ; the keys pressed in this frame

    lda #<dot
    sta SPR_LO
    lda #>dot
    sta SPR_HI
    lda #4
    sta px
    lda #28
    sta py
    lda #0
    sta old
    jsr plot

loop:
    lda FRAME       ; wait for the next frame
@wait:
    cmp FRAME
    beq @wait

    lda KEYS_LO
    sta keys
    ; your code: keep only the keys that went down, and update old
    sta new

    lda new
    and #%01000000  ; key 6: right
    beq @up
    inc px
    inc px
    jsr plot
@up:
    lda new
    and #%00000100  ; key 2: up
    beq loop
    dec py
    dec py
    jsr plot
    jmp loop

; Light the pixel at px, py.
plot:
    lda px
    sta SPR_X
    lda py
    sta SPR_Y
    lda #1
    sta DRAW
    rts

dot:
    .byte %10000000
`,
    solution: `px   = $10
py   = $11
keys = $12
old  = $13
new  = $14

    lda #<dot
    sta SPR_LO
    lda #>dot
    sta SPR_HI
    lda #4
    sta px
    lda #28
    sta py
    lda #0
    sta old
    jsr plot

loop:
    lda FRAME
@wait:
    cmp FRAME
    beq @wait

    lda KEYS_LO
    sta keys
    eor old         ; the keys that changed
    and keys        ; ... and are down now
    sta new
    lda keys        ; for the next frame
    sta old

    lda new
    and #%01000000
    beq @up
    inc px
    inc px
    jsr plot
@up:
    lda new
    and #%00000100
    beq loop
    dec py
    dec py
    jsr plot
    jmp loop

plot:
    lda px
    sta SPR_X
    lda py
    sta SPR_Y
    lda #1
    sta DRAW
    rts

dot:
    .byte %10000000
`,
    rules: [uses('EOR')],
    defaultSpeed: 4,
  },
  {
    id: 'fall-graph',
    chip: 'pixel',
    lessonId: 'fixed-point',
    lesson: 'Game engine · Fixed-point motion',
    title: 'Falling faster',
    learn: 'Add gravity to a speed in 8.8 fixed point, and stop it at a top speed.',
    frames: 50,
    description: `A dot falls from the top of the screen. Every frame, the program lights a pixel at x = the frame number and y = the dot's height, so the screen shows a graph of the fall.

The position and the speed are both 8.8 fixed point: a byte of whole pixels and a byte of 1/256 pixels. Adding the speed to the position is already there. Your part comes after it:

- Add \`GRAVITY\` to the speed: to \`v_frac\`, with the carry going on into \`v\`.
- Then, if \`v\` has reached \`MAX\`, set the speed to exactly \`MAX\` pixels: \`v\` = \`MAX\`, \`v_frac\` = 0.

The graph curves while the dot speeds up, and turns into a straight line at the top speed. The check runs 50 frames.`,
    starter: `GRAVITY = $10       ; 16/256 = 1/16 pixel per frame, added every frame
MAX     = 1         ; top speed: 1 pixel per frame
POINTS  = 40

t        = $10      ; the frame number: x of the next point
pos_frac = $11      ; the height: fraction
pos      = $12      ;   and pixels
v_frac   = $13      ; the speed: fraction
v        = $14      ;   and pixels

    lda #<dot
    sta SPR_LO
    lda #>dot
    sta SPR_HI
    lda #0
    sta t
    sta pos_frac
    sta pos
    sta v_frac
    sta v

loop:
    lda FRAME       ; wait for the next frame
@wait:
    cmp FRAME
    beq @wait
    jsr plot

    clc             ; position += speed
    lda pos_frac
    adc v_frac
    sta pos_frac
    lda pos
    adc v
    sta pos

    ; your code: speed += GRAVITY, at most MAX

    inc t
    lda t
    cmp #POINTS
    bne loop
done:
    jmp done

; Light the pixel at t, y.
plot:
    lda t
    sta SPR_X
    lda pos
    sta SPR_Y
    lda #1
    sta DRAW
    rts

dot:
    .byte %10000000
`,
    solution: `GRAVITY = $10
MAX     = 1
POINTS  = 40

t        = $10
pos_frac = $11
pos      = $12
v_frac   = $13
v        = $14

    lda #<dot
    sta SPR_LO
    lda #>dot
    sta SPR_HI
    lda #0
    sta t
    sta pos_frac
    sta pos
    sta v_frac
    sta v

loop:
    lda FRAME
@wait:
    cmp FRAME
    beq @wait
    jsr plot

    clc
    lda pos_frac
    adc v_frac
    sta pos_frac
    lda pos
    adc v
    sta pos

    clc             ; speed += GRAVITY
    lda v_frac
    adc #GRAVITY
    sta v_frac
    lda v
    adc #0          ; the carry from the fraction
    sta v
    cmp #MAX        ; at the top speed?
    bcc @next
    lda #MAX        ; then exactly MAX pixels
    sta v
    lda #0
    sta v_frac
@next:

    inc t
    lda t
    cmp #POINTS
    bne loop
done:
    jmp done

plot:
    lda t
    sta SPR_X
    lda pos
    sta SPR_Y
    lda #1
    sta DRAW
    rts

dot:
    .byte %10000000
`,
    defaultSpeed: 4,
  },
  {
    id: 'variable-jump',
    chip: 'pixel',
    lessonId: 'fixed-point',
    lesson: 'Game engine · Fixed-point motion',
    title: 'Hold to jump higher',
    learn: 'Use weak gravity while the jump key is held on the way up, and strong gravity otherwise.',
    frames: 70,
    input: [
      { frame: 4, key: 5, down: true },
      { frame: 30, key: 5, down: false },
      { frame: 40, key: 5, down: true },
      { frame: 43, key: 5, down: false },
    ],
    description: `As in the last exercise, the screen shows a graph: x is the frame number, y the height. Space (key 5) starts a jump with a speed of −1.25 pixels per frame, $FEC0 in 8.8 fixed point. Negative is up.

\`choose_gravity\` sets the gravity for this frame. Right now it always picks the strong \`GRAV_FALL\`, so every jump is a short hop. Make the jump depend on how long space is held: pick the weak \`GRAV_HOLD\` while the dot is still rising (\`v\` is negative) and space is held. Falling, or with space released, it stays \`GRAV_FALL\`.

The check runs 70 frames: it holds space for 26 frames (a high jump), then taps it for 3 frames (a low one).`,
    starter: `GROUND    = 28      ; y when standing
JUMP_HI   = $FE     ; start speed -1.25 = $FEC0
JUMP_LO   = $C0
GRAV_HOLD = $10     ; gravity while rising with space held: 1/16
GRAV_FALL = $30     ; gravity otherwise: 3/16
POINTS    = 64

t        = $10      ; the frame number: x of the next point
pos_frac = $11      ; the height
pos      = $12
v_frac   = $13      ; the speed, negative = up
v        = $14
grounded = $15      ; 1 = standing on the ground
grav     = $16      ; the gravity for this frame

    lda #<dot
    sta SPR_LO
    lda #>dot
    sta SPR_HI
    lda #0
    sta t
    sta pos_frac
    sta v_frac
    sta v
    lda #GROUND
    sta pos
    lda #1
    sta grounded

loop:
    lda FRAME       ; wait for the next frame
@wait:
    cmp FRAME
    beq @wait
    jsr plot

    lda grounded
    beq @air
    lda KEYS_LO
    and #%00100000  ; key 5: space
    beq @next
    lda #JUMP_LO    ; jump!
    sta v_frac
    lda #JUMP_HI
    sta v
    lda #0
    sta grounded
@air:
    jsr choose_gravity
    clc             ; speed += gravity
    lda v_frac
    adc grav
    sta v_frac
    lda v
    adc #0
    sta v
    clc             ; position += speed
    lda pos_frac
    adc v_frac
    sta pos_frac
    lda pos
    adc v
    sta pos
    lda v           ; still rising?
    bmi @next
    lda pos         ; or not yet down?
    cmp #GROUND
    bcc @next
    lda #GROUND     ; landed
    sta pos
    lda #0
    sta pos_frac
    sta v_frac
    sta v
    lda #1
    sta grounded
@next:
    inc t
    lda t
    cmp #POINTS
    bne loop
done:
    jmp done

; Set grav for this frame.
choose_gravity:
    lda #GRAV_FALL
    sta grav
    rts

; Light the pixel at t, y.
plot:
    lda t
    sta SPR_X
    lda pos
    sta SPR_Y
    lda #1
    sta DRAW
    rts

dot:
    .byte %10000000
`,
    solution: `GROUND    = 28
JUMP_HI   = $FE
JUMP_LO   = $C0
GRAV_HOLD = $10
GRAV_FALL = $30
POINTS    = 64

t        = $10
pos_frac = $11
pos      = $12
v_frac   = $13
v        = $14
grounded = $15
grav     = $16

    lda #<dot
    sta SPR_LO
    lda #>dot
    sta SPR_HI
    lda #0
    sta t
    sta pos_frac
    sta v_frac
    sta v
    lda #GROUND
    sta pos
    lda #1
    sta grounded

loop:
    lda FRAME
@wait:
    cmp FRAME
    beq @wait
    jsr plot

    lda grounded
    beq @air
    lda KEYS_LO
    and #%00100000
    beq @next
    lda #JUMP_LO
    sta v_frac
    lda #JUMP_HI
    sta v
    lda #0
    sta grounded
@air:
    jsr choose_gravity
    clc
    lda v_frac
    adc grav
    sta v_frac
    lda v
    adc #0
    sta v
    clc
    lda pos_frac
    adc v_frac
    sta pos_frac
    lda pos
    adc v
    sta pos
    lda v
    bmi @next
    lda pos
    cmp #GROUND
    bcc @next
    lda #GROUND
    sta pos
    lda #0
    sta pos_frac
    sta v_frac
    sta v
    lda #1
    sta grounded
@next:
    inc t
    lda t
    cmp #POINTS
    bne loop
done:
    jmp done

choose_gravity:
    lda #GRAV_FALL
    sta grav
    lda v
    bpl @done       ; falling: always strong
    lda KEYS_LO
    and #%00100000
    beq @done       ; space released
    lda #GRAV_HOLD
    sta grav
@done:
    rts

plot:
    lda t
    sta SPR_X
    lda pos
    sta SPR_Y
    lda #1
    sta DRAW
    rts

dot:
    .byte %10000000
`,
    defaultSpeed: 4,
  },
  {
    id: 'box-overlap',
    chip: 'pixel',
    lessonId: 'collision',
    lesson: 'Game engine · Collision',
    title: 'Do the boxes touch?',
    learn: 'Test two boxes for overlap one axis at a time, and return the answer in the carry.',
    description: `\`boxes\` holds 7 boxes of 4 bytes each: left, top, right, bottom. The main program tests box 0 against each of the others with \`overlap\` and draws the answer: 1 if they overlap, 0 if not. Write \`overlap\`.

It gets the offsets of the two boxes in X and Y (0, 4, 8 …). Two boxes overlap on one axis if each one's low edge is at most the other one's high edge: a.left ≤ b.right and b.left ≤ a.right. They overlap if that holds for x and for y. Edges that touch count.

Because top and bottom follow left and right, the same code checks both axes: run it once, add 1 to X and Y, and run it again. Return with the carry set for an overlap and clear for none.

The answers should read 0 1 0 1 1 1.`,
    starter: `n    = $10          ; the box to test against box 0
axes = $11          ; for overlap: the axes still to check

    lda #1
    sta n
next:
    ldx #0          ; box 0
    lda n           ; box n: offset n * 4
    asl
    asl
    tay
    jsr overlap
    lda #0          ; the carry becomes 0 or 1
    rol a
    sta FONT
    lda n           ; x = n * 8 - 4
    asl
    asl
    asl
    sec
    sbc #4
    sta SPR_X
    lda #13
    sta SPR_Y
    lda #5
    sta DRAW
    inc n
    lda n
    cmp #7
    bne next
    brk

; Do boxes X and Y overlap? Carry set if they do.
overlap:
    ; your code here
    clc
    rts

;           left top right bottom
boxes: .byte 10,  10,  17,  17      ; 0: the one to test against
       .byte 20,  10,  27,  17      ; 1: to the right of it
       .byte 14,  14,  21,  21      ; 2: overlapping its corner
       .byte 12,  20,  15,  25      ; 3: below it
       .byte 17,   5,  22,  10      ; 4: touching its corner
       .byte  0,   0,  40,  30      ; 5: around it
       .byte 11,  11,  12,  12      ; 6: inside it
`,
    solution: `n    = $10
axes = $11

    lda #1
    sta n
next:
    ldx #0
    lda n
    asl
    asl
    tay
    jsr overlap
    lda #0
    rol a
    sta FONT
    lda n
    asl
    asl
    asl
    sec
    sbc #4
    sta SPR_X
    lda #13
    sta SPR_Y
    lda #5
    sta DRAW
    inc n
    lda n
    cmp #7
    bne next
    brk

overlap:
    lda #2          ; two axes: x, then y
    sta axes
@axis:
    lda boxes+2,y   ; b.right ≥ a.left?
    cmp boxes,x
    bcc @apart
    lda boxes+2,x   ; a.right ≥ b.left?
    cmp boxes,y
    bcc @apart
    inx             ; from left/right to top/bottom
    iny
    dec axes
    bne @axis
    rts             ; carry still set from the last CMP
@apart:
    rts             ; carry clear from the BCC

boxes: .byte 10,  10,  17,  17
       .byte 20,  10,  27,  17
       .byte 14,  14,  21,  21
       .byte 12,  20,  15,  25
       .byte 17,   5,  22,  10
       .byte  0,   0,  40,  30
       .byte 11,  11,  12,  12
`,
  },
  {
    id: 'land-on-tiles',
    chip: 'pixel',
    lessonId: 'collision',
    lesson: 'Game engine · Collision',
    title: 'Land on the platforms',
    learn: 'Find the tile under a point with shifts and a mask, and use it to land on platforms.',
    frames: 60,
    description: `The level is a map of 8 × 4 tiles, each 8 × 8 pixels: 32 bytes in \`map\`, a row of 8 after the other, 1 for a solid tile. Five balls fall onto it, one after the other, 3 pixels per frame. After each step, \`drop\` asks \`solid\` about the two points under the ball's feet, and if either is in a solid tile, it puts the ball on top of that tile.

Write \`solid\`. It gets a point in X (x) and Y (y), and returns the tile there in A, with Z set if the tile is empty. The tile's number in the map is

  row × 8 + column = (y ÷ 8) × 8 + x ÷ 8

x ÷ 8 is three \`LSR\`. (y ÷ 8) × 8 is y with its low 3 bits cleared: \`AND #%11111000\`.

The ball at x = 22 stands half on a platform: it must land there because one of its feet does. The check runs 60 frames.`,
    starter: `SPEED = 3           ; pixels per frame

bx   = $10          ; the ball
by   = $11
col  = $12          ; for solid
i    = $13

    lda #<tile      ; draw the map
    sta SPR_LO
    lda #>tile
    sta SPR_HI
    ldx #0
@tile:
    lda map,x
    beq @empty
    txa             ; x = column * 8
    and #%00000111
    asl
    asl
    asl
    sta SPR_X
    txa             ; y = row * 8
    and #%11111000
    sta SPR_Y
    lda #8
    sta DRAW
@empty:
    inx
    cpx #32
    bne @tile

    lda #<ball
    sta SPR_LO
    lda #>ball
    sta SPR_HI
    lda #0
    sta i
@ball:
    ldx i
    lda drops,x
    jsr drop
    inc i
    lda i
    cmp #5
    bne @ball
done:
    jmp done

; Drop a ball at x = A until it lands.
drop:
    sta bx
    lda #0
    sta by
    jsr draw
@fall:
    lda FRAME       ; wait for the next frame
@wait:
    cmp FRAME
    beq @wait
    jsr draw        ; erase
    lda by
    clc
    adc #SPEED
    sta by
    adc #4          ; the feet: y + 4
    tay
    ldx bx          ; left foot
    jsr solid
    bne @land
    lda by
    clc
    adc #4
    tay
    lda bx          ; right foot: x + 3
    clc
    adc #3
    tax
    jsr solid
    bne @land
    jsr draw
    jmp @fall
@land:
    lda by          ; on top of the tile under the feet
    clc
    adc #4
    and #%11111000
    sec
    sbc #4
    sta by
    jmp draw

; The tile at x = X, y = Y in A; Z set if it's empty.
solid:
    ; your code here
    lda #0
    rts

draw:
    lda bx
    sta SPR_X
    lda by
    sta SPR_Y
    lda #4
    sta DRAW
    rts

drops: .byte 10, 22, 38, 44, 58

map:   .byte 0, 0, 0, 0, 0, 0, 0, 0
       .byte 0, 0, 0, 0, 0, 1, 1, 0
       .byte 0, 1, 1, 0, 0, 0, 0, 0
       .byte 1, 1, 1, 1, 1, 1, 1, 1

tile:  .byte %11111111
       .byte %10000001
       .byte %10000001
       .byte %10000001
       .byte %10000001
       .byte %10000001
       .byte %10000001
       .byte %11111111

ball:  .byte %01100000
       .byte %11110000
       .byte %11110000
       .byte %01100000
`,
    solution: `SPEED = 3

bx   = $10
by   = $11
col  = $12
i    = $13

    lda #<tile
    sta SPR_LO
    lda #>tile
    sta SPR_HI
    ldx #0
@tile:
    lda map,x
    beq @empty
    txa
    and #%00000111
    asl
    asl
    asl
    sta SPR_X
    txa
    and #%11111000
    sta SPR_Y
    lda #8
    sta DRAW
@empty:
    inx
    cpx #32
    bne @tile

    lda #<ball
    sta SPR_LO
    lda #>ball
    sta SPR_HI
    lda #0
    sta i
@ball:
    ldx i
    lda drops,x
    jsr drop
    inc i
    lda i
    cmp #5
    bne @ball
done:
    jmp done

drop:
    sta bx
    lda #0
    sta by
    jsr draw
@fall:
    lda FRAME
@wait:
    cmp FRAME
    beq @wait
    jsr draw
    lda by
    clc
    adc #SPEED
    sta by
    adc #4
    tay
    ldx bx
    jsr solid
    bne @land
    lda by
    clc
    adc #4
    tay
    lda bx
    clc
    adc #3
    tax
    jsr solid
    bne @land
    jsr draw
    jmp @fall
@land:
    lda by
    clc
    adc #4
    and #%11111000
    sec
    sbc #4
    sta by
    jmp draw

solid:
    txa             ; column = x / 8
    lsr
    lsr
    lsr
    sta col
    tya             ; row * 8 = y without its low 3 bits
    and #%11111000
    clc
    adc col
    tax
    lda map,x       ; sets Z for an empty tile
    rts

draw:
    lda bx
    sta SPR_X
    lda by
    sta SPR_Y
    lda #4
    sta DRAW
    rts

drops: .byte 10, 22, 38, 44, 58

map:   .byte 0, 0, 0, 0, 0, 0, 0, 0
       .byte 0, 0, 0, 0, 0, 1, 1, 0
       .byte 0, 1, 1, 0, 0, 0, 0, 0
       .byte 1, 1, 1, 1, 1, 1, 1, 1

tile:  .byte %11111111
       .byte %10000001
       .byte %10000001
       .byte %10000001
       .byte %10000001
       .byte %10000001
       .byte %10000001
       .byte %11111111

ball:  .byte %01100000
       .byte %11110000
       .byte %11110000
       .byte %01100000
`,
    rules: [uses('LSR')],
    defaultSpeed: 4,
  },
]
