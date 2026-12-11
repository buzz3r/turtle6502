# Turtle 6502

A browser playground for learning 6502 assembly. Programs control a turtle
through a memory-mapped "Turtle Chip", so every `STA` has a visible effect.

Try it online: <https://buzz3r.github.io/turtle6502>

```sh
npm install
npm run dev      # http://localhost:5173
npm test         # vitest
npm run build
```

## Pages

- `/`: the editor. `/?exercise=<id>` opens a specific exercise.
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
`404.html`, a copy of `index.html`, for `/exercises`, `/instructions` and the
lesson pages.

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
| `src/cc65/` | The real cc65 assembler and linker (ca65 + ld65, V2.19) compiled to WebAssembly, the linker config `turtle.cfg`, and the code that runs them |
| `src/asm/` | Built-in two-pass assembler with ca65-flavoured syntax (labels, `@local` labels, constants, `.byte/.word/.res/.asciiz/.org`, `<`/`>`). Used as a fallback and to compute exercise goals |
| `src/machine/` | The Turtle Chip at `$D000`, the machine (RAM + CPU + chip) and drawing comparison |
| `src/exercises/` | Exercises and the checker. Each exercise's goal is the drawing of its reference solution |
| `src/lessons/` | Lessons (`lessons.ts`), their content components, the shift diagram and the bit playground |
| `src/ui/` | Editor, screen, CPU/flags, Turtle Chip registers and zero page views |

## Assemblers

The app assembles with **ca65 + ld65** by default; the header lets you switch
to the built-in assembler. Turtle Chip registers are passed to ca65 with `-D`,
so programs don't need an `.include`. ld65 links with `src/cc65/turtle.cfg` and
writes a debug file, which provides the line numbers for the editor.

The WebAssembly files are committed. To rebuild them (needs Docker):

```sh
scripts/build-cc65.sh
```

It clones cc65 V2.19 into `.cc65-src` and compiles it with the
`emscripten/emsdk` image. The tests run the real ca65 too, and check that it
produces the same bytes as the built-in assembler for every exercise.

## Machine

- Programs load at `$0600`. With ca65, execution starts at the beginning of
  the `CODE` segment (`$0600`); the built-in assembler starts at the first
  instruction.
- `BRK`, or an `RTS` from the top level, stops the machine.
- Turtle Chip registers (`FORWARD`, `TURN`, `PEN`, `COLOR`, `X_LO`, `X_HI`,
  `Y_POS`, `HEADING`, `STATUS`, `KEY`, `RANDOM`, `FRAME`) and `KEY_UP/DOWN/LEFT/RIGHT`
  are predefined symbols.
- 256 heading units make a full circle; 0 is up, 64 is right.

## Adding an exercise

Add an entry to `EXERCISES` in `src/exercises/exercises.ts` with a starter and
a solution. `npm test` checks that the starter assembles but fails, and that
the solution passes.
