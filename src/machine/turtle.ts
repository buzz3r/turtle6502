// The Turtle Chip: a memory-mapped drawing device at $D000-$D0FF.

import turtleCfg from '../cc65/turtle.cfg?raw'
import { VECTORS, type Chip, type ChipDef } from './chip'

export { VECTORS }

export const IO_BASE = 0xd000
export const SCREEN_W = 320
export const SCREEN_H = 200
/** One frame at 60 Hz on a 1 MHz CPU. */
export const CYCLES_PER_FRAME = 16667

export interface RegisterInfo {
  name: string
  offset: number
  write: string
  read: string
}

export const REGISTERS: RegisterInfo[] = [
  { name: 'FORWARD', offset: 0x00, write: 'move forward n pixels', read: '–' },
  { name: 'BACK', offset: 0x01, write: 'move back n pixels', read: '–' },
  { name: 'TURN', offset: 0x02, write: 'turn right n units (256 = full circle)', read: '–' },
  { name: 'PEN', offset: 0x03, write: '0 = pen up, other = pen down', read: '1 if pen down' },
  { name: 'COLOR', offset: 0x04, write: 'pen color 0–15', read: 'pen color' },
  { name: 'X_LO', offset: 0x05, write: 'set X, low byte', read: 'X, low byte' },
  { name: 'X_HI', offset: 0x06, write: 'set X, high byte', read: 'X, high byte' },
  { name: 'Y_POS', offset: 0x07, write: 'set Y', read: 'Y' },
  { name: 'HEADING', offset: 0x08, write: 'set direction (0 = up, 64 = right)', read: 'direction' },
  { name: 'STATUS', offset: 0x09, write: '–', read: 'bit 7: at edge, bit 6: pen down' },
  { name: 'KEY', offset: 0x10, write: '–', read: 'last key pressed (cleared by reading)' },
  { name: 'RANDOM', offset: 0x11, write: '–', read: 'a random byte' },
  { name: 'FRAME', offset: 0x12, write: '–', read: 'frame counter, +1 every 1/60 s' },
  { name: 'IRQ_ENABLE', offset: 0x13, write: 'events that may interrupt (bits as in IRQ_FLAGS)', read: 'the same' },
  { name: 'IRQ_FLAGS', offset: 0x14, write: '1 bits clear those flags', read: 'events seen; bit 7: an enabled one is waiting' },
  { name: 'TIMER', offset: 0x15, write: 'count down n frames, 0 = stop', read: 'frames left' },
]

const R = Object.fromEntries(REGISTERS.map((r) => [r.name, r.offset])) as Record<string, number>

export const KEYS = { KEY_UP: 0x80, KEY_DOWN: 0x81, KEY_LEFT: 0x82, KEY_RIGHT: 0x83 }

/**
 * Interrupt events: bits of IRQ_ENABLE and IRQ_FLAGS. Modelled on the C64's
 * VIC-II ($D019/$D01A): flags latch until the program writes a 1 to them, and
 * IRQ_FLAGS bit 7 is set while an enabled flag is waiting.
 */
export const IRQ = { IRQ_FRAME: 0x01, IRQ_KEY: 0x02, IRQ_EDGE: 0x04, IRQ_TIMER: 0x08 }
const IRQ_EVENTS = 0x0f

/** Symbols every program can use without defining them. */
export const PREDEFINED_SYMBOLS: Record<string, number> = {
  ...Object.fromEntries(REGISTERS.map((r) => [r.name, IO_BASE + r.offset])),
  ...KEYS,
  ...IRQ,
  ...VECTORS,
}

export const PALETTE = [
  '#101018', '#f4f4f4', '#e8504a', '#5ad0c8', '#b45ad8', '#5ac85a', '#4a5ae8', '#f0e05a',
  '#e8963c', '#8c5a28', '#ff9a9a', '#585868', '#8c8c9c', '#aaf0aa', '#9aa8ff', '#c0c0cc',
]

export interface Segment {
  x1: number
  y1: number
  x2: number
  y2: number
  color: number
}

export class TurtleChip implements Chip {
  x = SCREEN_W / 2
  y = SCREEN_H / 2
  heading = 0
  penDown = false
  color = 1
  segments: Segment[] = []
  key = 0
  frame = 0
  /** Events allowed to interrupt (IRQ_ENABLE). */
  irqEnable = 0
  /** Events seen and not yet cleared (IRQ_FLAGS, bits 0–3). */
  irqFlags = 0
  /** Frames left on the timer; 0 = stopped. */
  timer = 0
  /** Number of writes per register offset, so the UI can flash written registers. */
  readonly writes = new Uint32Array(256)
  private frameCycles = 0
  private seed = 0x2f6b

  reset() {
    this.x = SCREEN_W / 2
    this.y = SCREEN_H / 2
    this.heading = 0
    this.penDown = false
    this.color = 1
    this.segments = []
    this.key = 0
    this.frame = 0
    this.irqEnable = 0
    this.irqFlags = 0
    this.timer = 0
    this.writes.fill(0)
    this.frameCycles = 0
    this.seed = 0x2f6b
  }

  get atEdge() {
    return this.x <= 0 || this.x >= SCREEN_W - 1 || this.y <= 0 || this.y >= SCREEN_H - 1
  }

  /** The IRQ line: an enabled event is waiting. */
  get irqLine() {
    return (this.irqFlags & this.irqEnable) !== 0
  }

  /** A key press: KEY holds it until read, and the key event is flagged. */
  pressKey(code: number) {
    this.key = code
    this.irqFlags |= IRQ.IRQ_KEY
  }

  /** Read with side effects (KEY is cleared, RANDOM advances). */
  read(offset: number): number {
    if (offset === R.KEY) {
      const k = this.key
      this.key = 0
      return k
    }
    if (offset === R.RANDOM) return this.nextRandom()
    return this.peek(offset)
  }

  /** Read without side effects, for displays. */
  peek(offset: number): number {
    const x = Math.round(this.x)
    switch (offset) {
      case R.PEN: return this.penDown ? 1 : 0
      case R.COLOR: return this.color
      case R.X_LO: return x & 0xff
      case R.X_HI: return x >> 8
      case R.Y_POS: return Math.round(this.y)
      case R.HEADING: return this.heading
      case R.STATUS: return (this.atEdge ? 0x80 : 0) | (this.penDown ? 0x40 : 0)
      case R.KEY: return this.key
      case R.RANDOM: return this.seed & 0xff
      case R.FRAME: return this.frame & 0xff
      case R.IRQ_ENABLE: return this.irqEnable
      case R.IRQ_FLAGS: return this.irqFlags | (this.irqLine ? 0x80 : 0)
      case R.TIMER: return this.timer
      default: return 0
    }
  }

  write(offset: number, v: number) {
    this.writes[offset & 0xff]++
    switch (offset) {
      case R.FORWARD: this.move(v); break
      case R.BACK: this.move(-v); break
      case R.TURN: this.heading = (this.heading + v) & 0xff; break
      case R.PEN: this.penDown = v !== 0; break
      case R.COLOR: this.color = v & 0x0f; break
      case R.X_LO: this.x = clamp((Math.round(this.x) & 0xff00) | v, SCREEN_W - 1); break
      case R.X_HI: this.x = clamp((v << 8) | (Math.round(this.x) & 0xff), SCREEN_W - 1); break
      case R.Y_POS: this.y = clamp(v, SCREEN_H - 1); break
      case R.HEADING: this.heading = v; break
      case R.IRQ_ENABLE: this.irqEnable = v & IRQ_EVENTS; break
      case R.IRQ_FLAGS: this.irqFlags &= ~v; break // writing a 1 clears that flag
      case R.TIMER: this.timer = v; break
    }
  }

  /** Advance the frame counter and the timer by the given number of CPU cycles. */
  tick(cycles: number) {
    this.frameCycles += cycles
    while (this.frameCycles >= CYCLES_PER_FRAME) {
      this.frameCycles -= CYCLES_PER_FRAME
      this.frame = (this.frame + 1) & 0xff
      this.irqFlags |= IRQ.IRQ_FRAME
      if (this.timer > 0 && --this.timer === 0) this.irqFlags |= IRQ.IRQ_TIMER
    }
  }

  private move(dist: number) {
    if (dist === 0) return
    const angle = (this.heading / 256) * Math.PI * 2
    const dx = Math.sin(angle) * dist
    const dy = -Math.cos(angle) * dist
    const maxX = SCREEN_W - 1
    const maxY = SCREEN_H - 1

    // Stop at the screen edge: find the largest t in [0, 1] that stays inside.
    let t = 1
    let snapX: number | undefined
    let snapY: number | undefined
    const limit = (pos: number, d: number, max: number) => {
      if (Math.abs(d) < 1e-9) return undefined
      const bound = d > 0 ? max : 0
      const tb = (bound - pos) / d
      return tb < t ? { tb, bound } : undefined
    }
    const lx = limit(this.x, dx, maxX)
    if (lx) {
      t = Math.max(0, lx.tb)
      snapX = lx.bound
    }
    const ly = limit(this.y, dy, maxY)
    if (ly) {
      t = Math.max(0, ly.tb)
      snapY = ly.bound
      snapX = undefined
    }
    if (lx || ly) this.irqFlags |= IRQ.IRQ_EDGE // the move ran into the edge

    const nx = snapX ?? this.x + dx * t
    const ny = snapY ?? this.y + dy * t
    if (this.penDown && (nx !== this.x || ny !== this.y)) {
      this.segments.push({ x1: this.x, y1: this.y, x2: nx, y2: ny, color: this.color })
    }
    this.x = nx
    this.y = ny
  }

  private nextRandom() {
    // 16-bit xorshift: deterministic, so exercises are reproducible.
    let s = this.seed
    s ^= (s << 7) & 0xffff
    s ^= s >> 9
    s ^= (s << 8) & 0xffff
    this.seed = s
    return s & 0xff
  }
}

function clamp(v: number, max: number) {
  return Math.min(Math.max(v, 0), max)
}

export const TURTLE_CHIP: ChipDef<TurtleChip> = {
  id: 'turtle',
  name: 'Turtle Chip',
  ioBase: IO_BASE,
  symbols: PREDEFINED_SYMBOLS,
  linkerConfig: turtleCfg,
  create: () => new TurtleChip(),
}
