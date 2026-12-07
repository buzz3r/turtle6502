# Turtle 6502

A browser playground for learning 6502 assembly. Programs control a turtle
through a memory-mapped "Turtle Chip", so every `STA` has a visible effect.

```sh
npm install
npm run dev      # http://localhost:5173
npm test         # vitest
npm run build
```

## Structure

| Path | What |
|---|---|
| `src/emu/` | Opcode table, disassembler and a cycle-counting NMOS 6502 |
| `src/asm/` | Two-pass assembler with ca65-flavoured syntax (labels, `@local` labels, constants, `.byte/.word/.res/.asciiz/.org`, `<`/`>`) |
| `src/machine/` | The Turtle Chip at `$D000`, the machine (RAM + CPU + chip) and drawing comparison |
| `src/exercises/` | Exercises and the checker. Each exercise's goal is the drawing of its reference solution |
| `src/ui/` | Editor, screen, CPU/flags, Turtle Chip registers and zero page views |

## Machine

- Programs load at `$0600`. Execution starts at the first instruction.
- `BRK`, or an `RTS` from the top level, stops the machine.
- Turtle Chip registers (`FORWARD`, `TURN`, `PEN`, `COLOR`, `X_LO`, `X_HI`,
  `Y`, `HEADING`, `STATUS`, `KEY`, `RANDOM`, `FRAME`) and `KEY_UP/DOWN/LEFT/RIGHT`
  are predefined symbols.
- 256 heading units make a full circle; 0 is up, 64 is right.

## Adding an exercise

Add an entry to `EXERCISES` in `src/exercises/exercises.ts` with a starter and
a solution. `npm test` checks that the starter assembles but fails, and that
the solution passes.
