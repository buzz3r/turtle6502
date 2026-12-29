# Turtle 6502

A browser playground for learning 6502 assembly. Programs control a turtle
through a memory-mapped "Turtle Chip", so every `STA` has a visible effect.

Try it online: <https://buzz3r.github.io/turtle6502>

![The editor with the first exercise: the task, the code with the current line marked, the turtle's screen with the run controls, and the CPU and zero page views](screenshot.png)

```sh
npm install
npm run dev      # http://localhost:5173
npm test         # vitest
npm run build
```

## Pages

- `/`: the landing page, linking to the other pages and back to the last
  exercise. Unknown paths show it too.
- `/editor`: the editor with an exercise. `/editor?exercise=<id>` opens a
  specific exercise; the older `/?exercise=<id>` links still work.
- `/playground`: the editor without an exercise, for your own programs. Pick
  the Turtle Chip or the Pixel Chip, and open and save `.s` files.
- `/exercises`: all exercises with what each one teaches and a preview of its
  goal.
- `/lessons` and `/lessons/<id>`: background reading with diagrams and small
  experiments. An exercise's `lessonId` links it to its lesson.
- `/instructions`: every 6502 instruction with its address modes, opcodes and
  cycles, plus the assembler syntax, with a search. `/instructions#LDA` jumps to
  one entry.

A static host must serve `index.html` for these paths too.

## Publishing

Every push to `main` runs `.github/workflows/pages.yml`: it tests, builds the
site for `/<repo>/` and deploys it to GitHub Pages. GitHub Pages serves
`404.html`, a copy of `index.html`, for `/editor`, `/exercises`,
`/instructions`, `/playground` and the lesson pages.

## Credits

- [cc65](https://github.com/cc65/cc65) provides the assembler and linker
  (zlib license, see `src/cc65/wasm/LICENSE`).
- The lessons follow the structure of Jim Butterfield's *Machine Language for
  Commodore Machines*. Their text, examples and graphics are our own; the book
  is not included.

## Structure

| Path | What |
|---|---|
| `src/emu/` | Opcode table, disassembler and a cycle-counting NMOS 6502 |
| `src/cc65/` | The real cc65 assembler and linker (ca65 + ld65, V2.19) compiled to WebAssembly, the linker configs `turtle.cfg` and `pixel.cfg`, the code that runs them, and the assembled program type (`program.ts`) |
| `src/machine/` | The `Chip` interface (`chip.ts`), the Turtle Chip and the Pixel Chip, the machine (RAM + CPU + one chip, the Turtle Chip by default) and drawing comparison |
| `src/exercises/` | Exercises and the checker. Each exercise's goal is what its reference solution leaves on its chip (for the Turtle Chip: the drawing). `chips.ts` lists the chips an exercise can name with `chip:` and how each is graded |
| `src/lessons/` | Lessons (`lessons.ts`), their content components, the shift diagram and the bit playground |
| `src/ui/` | Editor, CPU/flags and zero page views, and each chip's screen, register panel and goal preview (`chipViews.tsx` maps a chip to them) |

## Assembler

Everything is assembled with **ca65 + ld65**: the editor, the checker, the
exercise goals and the tests. The chip's registers are passed to ca65 with
`-D`, so programs don't need an `.include`. ld65 links with the chip's config
(`src/cc65/turtle.cfg` or `pixel.cfg`) and writes a debug file, which provides
the line numbers for the editor. ca65 runs asynchronously, so a goal or a check
result arrives a moment after it is asked for.

The WebAssembly files are committed. To rebuild them (needs Docker):

```sh
scripts/build-cc65.sh
```

It clones cc65 V2.19 into `.cc65-src` and compiles it with the
`emscripten/emsdk` image.

## Machine

- Programs load at `$0600`, and execution starts there: at the beginning of
  the `CODE` segment.
- `BRK`, or an `RTS` from the top level, stops the machine.
- Turtle Chip registers (`FORWARD`, `BACK`, `TURN`, `PEN`, `COLOR`, `X_LO`,
  `X_HI`, `Y_POS`, `HEADING`, `STATUS`, `KEY`, `RANDOM`, `FRAME`,
  `IRQ_ENABLE`, `IRQ_FLAGS`, `TIMER`), `KEY_UP/DOWN/LEFT/RIGHT`, the interrupt
  events and the two vectors are predefined symbols.
- 256 heading units make a full circle; 0 is up, 64 is right.
- A frame is 16,667 cycles (60 Hz at 1 MHz).
- An exercise with `chip: 'pixel'` runs on the Pixel Chip instead (below).

## Pixel Chip

A 64×32 black-and-white screen for small games, in the spirit of CHIP-8
(`src/machine/pixel.ts`). Its registers are also at `$D000`, and are
predefined symbols like the Turtle Chip's.

- The screen is RAM at `SCREEN` (`$0200`–`$02FF`): 32 rows of 8 bytes, bit 7
  is the leftmost pixel. Programs can store to it directly.
- Sprites are 8 pixels wide, one byte per row. Set `SPR_X`, `SPR_Y` and the
  data address in `SPR_LO`/`SPR_HI`, then write the number of rows to `DRAW`.
  Drawing uses XOR: drawing a sprite again erases it, and `COLLIDE` is 1 if the
  last `DRAW` turned a pixel off. The position wraps; pixels past the right or
  bottom edge are cut off. `CLS` clears the screen.
- `FONT`: writing a hex digit points the sprite at its 4×5 glyph. The font is
  at `FONT_DATA` (`$0300`), copied there at reset.
- A 16-key keypad: `KEYS_LO`/`KEYS_HI` show the keys held (bit n = key n),
  `KEY` the last key pressed (`$80` + key, cleared by reading). The keyboard's
  1234/QWER/ASDF/ZXCV block is the keypad; the arrows press 2/4/6/8 and space
  presses 5.
- `DELAY` counts down once per frame and flags `IRQ_TIMER` when it reaches 0;
  the editor beeps while `SOUND` is above 0. `RANDOM`, `FRAME`, `IRQ_ENABLE`
  and `IRQ_FLAGS` work as on the Turtle Chip (events `IRQ_FRAME`, `IRQ_KEY`,
  `IRQ_TIMER`).
- A Pixel Chip exercise's goal is the screen its solution leaves.

## Interrupts

The Turtle Chip raises interrupts like the C64's VIC-II: events latch in a
flag register until the program writes a 1 to them.

| Register | Address | Read | Write |
|---|---|---|---|
| `IRQ_ENABLE` | `$D013` | enabled events | which events may interrupt |
| `IRQ_FLAGS` | `$D014` | events that happened; bit 7 = an enabled one is waiting | 1 bits clear (acknowledge) those flags |
| `TIMER` | `$D015` | frames left | count down n frames, then flag `IRQ_TIMER` and stop; 0 = stop |

| Event | Bit | Happens when |
|---|---|---|
| `IRQ_FRAME` | `$01` | a new frame starts |
| `IRQ_KEY` | `$02` | a key is pressed |
| `IRQ_EDGE` | `$04` | a move runs into the edge of the screen |
| `IRQ_TIMER` | `$08` | `TIMER` reaches 0 |

- The chip's IRQ line is active while an enabled event is flagged. The CPU
  takes it before the next instruction when the I flag is clear, and jumps
  through `IRQ_VECTOR` (`$FFFE`). The I flag is set at reset, so programs
  need `CLI`.
- `IRQ_VECTOR` and `NMI_VECTOR` (`$FFFA`) are ordinary RAM and start empty. An
  interrupt with an empty vector stops the program with a message.
- In the editor, Esc raises an NMI. It can't be masked with `SEI`.
- `BRK` still stops the machine; it doesn't go through the IRQ vector.
- While a handler runs, the editor marks the current line violet and the
  gutter shows IRQ or NMI. Below the Turtle Chip registers, lights show which
  events are flagged and enabled.
- The checker reports a handler that runs more than 20 times per frame: it
  doesn't acknowledge its event.

## Adding an exercise

Add an entry to `EXERCISES` in `src/exercises/exercises.ts` with a starter and
a solution. `npm test` checks that the starter assembles but fails, and that
the solution passes.

Every graded program must stop by itself within 5,000,000 cycles (about 300
frames), interrupt programs too: their handler counts, and the main program
ends with `BRK` when the count is reached.

Programs that never stop, like games, set `frames`: the checker runs them that
many frames and then compares. `input` lists keys pressed and released at the
start of given frames, so these exercises can be graded with the keyboard
(see `pixel-paddle`). Without `frames`, the checker can't press keys, so such
exercises have no solution and aren't graded.

To add a chip, implement `Chip` (`src/machine/chip.ts`), and register it in
`src/exercises/chips.ts` (goal and comparison) and `src/ui/chipViews.tsx`
(screen, register panel and preview).
