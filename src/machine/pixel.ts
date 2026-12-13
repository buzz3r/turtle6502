// The Pixel Chip: a 64×32 black-and-white screen for small games, in the
// spirit of CHIP-8. The screen is a page of RAM, sprites are drawn with XOR
// and report collisions, a built-in font shows hex digits, and there are a
// 16-key keypad, a delay timer and a sound timer.

import pixelCfg from '../cc65/pixel.cfg?raw'
import { CYCLES_PER_FRAME, VECTORS, type Chip, type ChipDef, type RegisterInfo } from './chip'

export const PIXEL_IO_BASE = 0xd000
export const PIXEL_W = 64
export const PIXEL_H = 32
/** 8 pixels per byte, bit 7 is the leftmost. */
export const BYTES_PER_ROW = PIXEL_W / 8
/** The screen: 32 rows of 8 bytes, exactly one page. */
export const SCREEN = 0x0200
export const SCREEN_SIZE = BYTES_PER_ROW * PIXEL_H
/** The hex font: 16 glyphs, 5 rows each, 4 pixels wide in the high nibble. */
export const FONT_DATA = 0x0300
export const FONT_HEIGHT = 5

/** The address of the byte that holds pixel (x, y): SCREEN + y × 8 + x ÷ 8. */
export const pixelAddress = (x: number, y: number) => SCREEN + y * BYTES_PER_ROW + (x >> 3)
/** The bit of pixel x in its byte: bit 7 is the leftmost pixel. */
export const pixelMask = (x: number) => 0x80 >> (x & 7)

const FONT = [
  0xf0, 0x90, 0x90, 0x90, 0xf0, // 0
  0x20, 0x60, 0x20, 0x20, 0x70, // 1
  0xf0, 0x10, 0xf0, 0x80, 0xf0, // 2
  0xf0, 0x10, 0xf0, 0x10, 0xf0, // 3
  0x90, 0x90, 0xf0, 0x10, 0x10, // 4
  0xf0, 0x80, 0xf0, 0x10, 0xf0, // 5
  0xf0, 0x80, 0xf0, 0x90, 0xf0, // 6
  0xf0, 0x10, 0x20, 0x40, 0x40, // 7
  0xf0, 0x90, 0xf0, 0x90, 0xf0, // 8
  0xf0, 0x90, 0xf0, 0x10, 0xf0, // 9
  0xf0, 0x90, 0xf0, 0x90, 0x90, // A
  0xe0, 0x90, 0xe0, 0x90, 0xe0, // B
  0xf0, 0x80, 0x80, 0x80, 0xf0, // C
  0xe0, 0x90, 0x90, 0x90, 0xe0, // D
  0xf0, 0x80, 0xf0, 0x80, 0xf0, // E
  0xf0, 0x80, 0xf0, 0x80, 0x80, // F
]

export const PIXEL_REGISTERS: RegisterInfo[] = [
  { name: 'CLS', offset: 0x00, write: 'clear the screen', read: '–' },
  { name: 'SPR_X', offset: 0x01, write: 'sprite x, 0–63', read: 'sprite x' },
  { name: 'SPR_Y', offset: 0x02, write: 'sprite y, 0–31', read: 'sprite y' },
  { name: 'SPR_LO', offset: 0x03, write: 'sprite address, low byte', read: 'the same' },
  { name: 'SPR_HI', offset: 0x04, write: 'sprite address, high byte', read: 'the same' },
  { name: 'DRAW', offset: 0x05, write: 'draw n rows of the sprite with XOR', read: '–' },
  { name: 'COLLIDE', offset: 0x06, write: '–', read: '1 if the last DRAW turned a pixel off' },
  { name: 'FONT', offset: 0x07, write: 'point the sprite at hex digit n (5 rows)', read: '–' },
  { name: 'KEYS_LO', offset: 0x08, write: '–', read: 'keys 0–7 held (bit n = key n)' },
  { name: 'KEYS_HI', offset: 0x09, write: '–', read: 'keys 8–F held (bit n = key 8+n)' },
  { name: 'DELAY', offset: 0x0a, write: 'count down n frames', read: 'frames left' },
  { name: 'SOUND', offset: 0x0b, write: 'beep for n frames', read: 'frames left' },
  { name: 'KEY', offset: 0x10, write: '–', read: 'last key pressed: $80 + key, 0 = none (cleared by reading)' },
  { name: 'RANDOM', offset: 0x11, write: '–', read: 'a random byte' },
  { name: 'FRAME', offset: 0x12, write: '–', read: 'frame counter, +1 every 1/60 s' },
  { name: 'IRQ_ENABLE', offset: 0x13, write: 'events that may interrupt (bits as in IRQ_FLAGS)', read: 'the same' },
  { name: 'IRQ_FLAGS', offset: 0x14, write: '1 bits clear those flags', read: 'events seen; bit 7: an enabled one is waiting' },
]

const R = Object.fromEntries(PIXEL_REGISTERS.map((r) => [r.name, r.offset])) as Record<string, number>

/** Interrupt events, with the same bits as on the Turtle Chip. TIMER: DELAY reached 0. */
export const PIXEL_IRQ = { IRQ_FRAME: 0x01, IRQ_KEY: 0x02, IRQ_TIMER: 0x08 }
const IRQ_EVENTS = 0x0b

export const PIXEL_SYMBOLS: Record<string, number> = {
  ...Object.fromEntries(PIXEL_REGISTERS.map((r) => [r.name, PIXEL_IO_BASE + r.offset])),
  SCREEN,
  FONT_DATA,
  ...PIXEL_IRQ,
  ...VECTORS,
}

export class PixelChip implements Chip {
  private ram: Uint8Array = new Uint8Array(0x10000)
  sprX = 0
  sprY = 0
  sprAddr = 0
  collide = 0
  /** Keys held: bit n = key n. */
  keys = 0
  /** Last key pressed, $80 + key; 0 = none. */
  key = 0
  delay = 0
  sound = 0
  frame = 0
  irqEnable = 0
  irqFlags = 0
  readonly writes = new Uint32Array(256)
  private frameCycles = 0
  private seed = 0x2f6b

  attach(ram: Uint8Array) {
    this.ram = ram
  }

  reset() {
    this.ram.fill(0, SCREEN, SCREEN + SCREEN_SIZE)
    this.ram.set(FONT, FONT_DATA)
    this.sprX = this.sprY = this.sprAddr = this.collide = 0
    this.keys = this.key = 0
    this.delay = this.sound = this.frame = 0
    this.irqEnable = this.irqFlags = 0
    this.writes.fill(0)
    this.frameCycles = 0
    this.seed = 0x2f6b
  }

  get irqLine() {
    return (this.irqFlags & this.irqEnable) !== 0
  }

  /** A copy of the screen's 256 bytes. */
  screen(): Uint8Array {
    return this.ram.slice(SCREEN, SCREEN + SCREEN_SIZE)
  }

  pixel(x: number, y: number): boolean {
    return (this.ram[pixelAddress(x, y)] & pixelMask(x)) !== 0
  }

  /** Press or release key 0–15 of the keypad. */
  setKey(k: number, down: boolean) {
    const bit = 1 << (k & 0x0f)
    if (down) {
      if (!(this.keys & bit)) {
        this.key = 0x80 | (k & 0x0f)
        this.irqFlags |= PIXEL_IRQ.IRQ_KEY
      }
      this.keys |= bit
    } else {
      this.keys &= ~bit
    }
  }

  read(offset: number): number {
    if (offset === R.KEY) {
      const k = this.key
      this.key = 0
      return k
    }
    if (offset === R.RANDOM) return this.nextRandom()
    return this.peek(offset)
  }

  peek(offset: number): number {
    switch (offset) {
      case R.SPR_X: return this.sprX
      case R.SPR_Y: return this.sprY
      case R.SPR_LO: return this.sprAddr & 0xff
      case R.SPR_HI: return this.sprAddr >> 8
      case R.COLLIDE: return this.collide
      case R.KEYS_LO: return this.keys & 0xff
      case R.KEYS_HI: return this.keys >> 8
      case R.DELAY: return this.delay
      case R.SOUND: return this.sound
      case R.KEY: return this.key
      case R.RANDOM: return this.seed & 0xff
      case R.FRAME: return this.frame
      case R.IRQ_ENABLE: return this.irqEnable
      case R.IRQ_FLAGS: return this.irqFlags | (this.irqLine ? 0x80 : 0)
      default: return 0
    }
  }

  write(offset: number, v: number) {
    this.writes[offset & 0xff]++
    switch (offset) {
      case R.CLS: this.ram.fill(0, SCREEN, SCREEN + SCREEN_SIZE); break
      case R.SPR_X: this.sprX = v; break
      case R.SPR_Y: this.sprY = v; break
      case R.SPR_LO: this.sprAddr = (this.sprAddr & 0xff00) | v; break
      case R.SPR_HI: this.sprAddr = (v << 8) | (this.sprAddr & 0xff); break
      case R.DRAW: this.draw(v); break
      case R.FONT: this.sprAddr = FONT_DATA + (v & 0x0f) * FONT_HEIGHT; break
      case R.DELAY: this.delay = v; break
      case R.SOUND: this.sound = v; break
      case R.IRQ_ENABLE: this.irqEnable = v & IRQ_EVENTS; break
      case R.IRQ_FLAGS: this.irqFlags &= ~v; break // writing a 1 clears that flag
    }
  }

  tick(cycles: number) {
    this.frameCycles += cycles
    while (this.frameCycles >= CYCLES_PER_FRAME) {
      this.frameCycles -= CYCLES_PER_FRAME
      this.frame = (this.frame + 1) & 0xff
      this.irqFlags |= PIXEL_IRQ.IRQ_FRAME
      if (this.delay > 0 && --this.delay === 0) this.irqFlags |= PIXEL_IRQ.IRQ_TIMER
      if (this.sound > 0) this.sound--
    }
  }

  /**
   * XOR `rows` bytes from the sprite address onto the screen at (SPR_X, SPR_Y).
   * The position wraps around the screen; pixels past the right or bottom
   * edge are cut off.
   */
  private draw(rows: number) {
    const x = this.sprX % PIXEL_W
    const y0 = this.sprY % PIXEL_H
    const shift = x & 7
    const col = x >> 3
    this.collide = 0
    for (let i = 0; i < rows && y0 + i < PIXEL_H; i++) {
      const bits = this.ram[(this.sprAddr + i) & 0xffff]
      const row = SCREEN + (y0 + i) * BYTES_PER_ROW
      this.xor(row + col, bits >> shift)
      if (shift && col + 1 < BYTES_PER_ROW) this.xor(row + col + 1, (bits << (8 - shift)) & 0xff)
    }
  }

  private xor(addr: number, bits: number) {
    if (this.ram[addr] & bits) this.collide = 1
    this.ram[addr] ^= bits
  }

  private nextRandom() {
    // The same 16-bit xorshift as the Turtle Chip: deterministic, so runs repeat.
    let s = this.seed
    s ^= (s << 7) & 0xffff
    s ^= s >> 9
    s ^= (s << 8) & 0xffff
    this.seed = s
    return s & 0xff
  }
}

export const PIXEL_CHIP: ChipDef<PixelChip> = {
  id: 'pixel',
  name: 'Pixel Chip',
  ioBase: PIXEL_IO_BASE,
  symbols: PIXEL_SYMBOLS,
  linkerConfig: pixelCfg,
  create: () => new PixelChip(),
}
