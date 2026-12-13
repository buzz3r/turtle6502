import { useReducer, useRef, useState, type MouseEvent } from 'react'
import {
  FONT_HEIGHT,
  PIXEL_H,
  PIXEL_IO_BASE,
  PIXEL_SYMBOLS,
  PIXEL_W,
  PixelChip,
  SCREEN,
  pixelAddress,
  pixelMask,
} from '../machine/pixel'
import { hex2 } from './bits'

const hex4 = (v: number) => '$' + v.toString(16).toUpperCase().padStart(4, '0')
const bin8 = (v: number) => v.toString(2).padStart(8, '0')

/** Which of the screen's 256 bytes holds pixel (x, y). */
const byteIndex = (x: number, y: number) => pixelAddress(x, y) - SCREEN

/**
 * The 64×32 screen drawn from a copy of its 256 bytes, with byte boundaries
 * marked. `selected` outlines the byte that holds that pixel.
 */
function PixelGrid({
  screen,
  selected,
  onPixel,
}: {
  screen: Uint8Array
  selected?: { x: number; y: number }
  onPixel?: (x: number, y: number) => void
}) {
  const lit: { x: number; y: number }[] = []
  for (let y = 0; y < PIXEL_H; y++) {
    for (let x = 0; x < PIXEL_W; x++) if (screen[byteIndex(x, y)] & pixelMask(x)) lit.push({ x, y })
  }
  const click = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = Math.floor(((e.clientX - r.left) / r.width) * PIXEL_W)
    const y = Math.floor(((e.clientY - r.top) / r.height) * PIXEL_H)
    if (x >= 0 && x < PIXEL_W && y >= 0 && y < PIXEL_H) onPixel?.(x, y)
  }
  return (
    <svg
      className={`pixel-grid${onPixel ? ' is-clickable' : ''}`}
      viewBox={`0 0 ${PIXEL_W} ${PIXEL_H}`}
      onClick={click}
      role="img"
      aria-label="The Pixel Chip's screen"
    >
      <rect width={PIXEL_W} height={PIXEL_H} fill="#101018" />
      {[...Array(PIXEL_H - 1).keys()].map((i) => (
        <line key={`r${i}`} x1={0} x2={PIXEL_W} y1={i + 1} y2={i + 1} className="pixel-grid-row" />
      ))}
      {[...Array(PIXEL_W / 8 - 1).keys()].map((i) => (
        <line key={`c${i}`} y1={0} y2={PIXEL_H} x1={(i + 1) * 8} x2={(i + 1) * 8} className="pixel-grid-byte" />
      ))}
      {lit.map(({ x, y }) => (
        <rect key={`${x},${y}`} x={x + 0.06} y={y + 0.06} width={0.88} height={0.88} fill="#e8f0e0" />
      ))}
      {selected && (
        <rect x={selected.x & ~7} y={selected.y} width={8} height={1} className="pixel-grid-selected" />
      )}
    </svg>
  )
}

/** The bits of a byte, with one bit marked. */
function Bits({ value, mark }: { value: number; mark?: number }) {
  return (
    <code>
      %
      {bin8(value)
        .split('')
        .map((b, i) => (
          <span key={i} className={7 - i === mark ? 'bit-mark' : undefined}>
            {b}
          </span>
        ))}
    </code>
  )
}

/** Click pixels of the screen: see which byte and bit holds each one. */
export function ScreenMemoryWidget() {
  const [screen, setScreen] = useState(() => {
    const s = new Uint8Array(256)
    s[byteIndex(13, 2)] = pixelMask(13)
    return s
  })
  const [sel, setSel] = useState({ x: 13, y: 2 })
  const i = byteIndex(sel.x, sel.y)
  const bit = 7 - (sel.x & 7)

  const toggle = (x: number, y: number) => {
    setSel({ x, y })
    setScreen((s) => {
      const next = s.slice()
      next[byteIndex(x, y)] ^= pixelMask(x)
      return next
    })
  }

  return (
    <div className="pixel-widget">
      <PixelGrid screen={screen} selected={sel} onPixel={toggle} />
      <div className="pixel-widget-out">
        <div>
          pixel x = <b>{sel.x}</b>, y = <b>{sel.y}</b>
        </div>
        <div>
          byte: <code>SCREEN</code> + {sel.y} × 8 + {sel.x} ÷ 8 = <code>SCREEN</code> + {i} ={' '}
          <code>{hex4(SCREEN + i)}</code>
        </div>
        <div>
          bit {bit} ({sel.x} mod 8 = {sel.x & 7} from the left): mask <Bits value={pixelMask(sel.x)} mark={bit} /> ={' '}
          {hex2(pixelMask(sel.x))}
        </div>
        <div>
          the byte holds <Bits value={screen[i]} mark={bit} /> = {hex2(screen[i])}
        </div>
        <div className="muted">Click pixels to switch them on and off.</div>
      </div>
    </div>
  )
}

const SPRITE_ADDR = 0x1000
const SHIP = [0x18, 0x3c, 0x7e, 0xff, 0x24]

/**
 * Edit a sprite and draw it on a real Pixel Chip with DRAW: see XOR, erasing
 * by drawing twice, COLLIDE, and the font.
 */
export function SpriteWidget() {
  const machine = useRef<{ chip: PixelChip; ram: Uint8Array } | null>(null)
  if (!machine.current) {
    const ram = new Uint8Array(0x10000)
    const chip = new PixelChip()
    chip.attach(ram)
    chip.reset()
    machine.current = { chip, ram }
  }
  const { chip, ram } = machine.current
  const [rows, setRows] = useState(SHIP)
  const [x, setX] = useState(28)
  const [y, setY] = useState(13)
  const [digit, setDigit] = useState(0xa)
  const [last, setLast] = useState<string | null>(null)
  const [, redraw] = useReducer((n: number) => n + 1, 0)

  const write = (name: string, v: number) => chip.write(PIXEL_SYMBOLS[name] - PIXEL_IO_BASE, v)
  const place = () => {
    write('SPR_X', x)
    write('SPR_Y', y)
  }
  const draw = () => {
    ram.set(rows, SPRITE_ADDR)
    place()
    write('SPR_LO', SPRITE_ADDR & 0xff)
    write('SPR_HI', SPRITE_ADDR >> 8)
    write('DRAW', rows.length)
    setLast(`DRAW ${rows.length} rows at (${x}, ${y})`)
    redraw()
  }
  const drawDigit = () => {
    place()
    write('FONT', digit)
    write('DRAW', FONT_HEIGHT)
    setLast(`FONT ${digit.toString(16).toUpperCase()}, DRAW 5 at (${x}, ${y})`)
    redraw()
  }
  const cls = () => {
    write('CLS', 0)
    setLast(null)
    redraw()
  }
  const toggleBit = (row: number, col: number) => setRows((r) => r.map((b, i) => (i === row ? b ^ (0x80 >> col) : b)))
  const clampTo = (max: number, set: (v: number) => void) => (e: { target: { value: string } }) =>
    set(Math.max(0, Math.min(max, Number(e.target.value) || 0)))

  return (
    <div className="pixel-widget sprite-widget">
      <div className="sprite-editor">
        <div className="sprite-cells" style={{ gridTemplateRows: `repeat(${rows.length}, 18px)` }}>
          {rows.map((b, row) =>
            [...Array(8).keys()].map((col) => (
              <button
                key={`${row},${col}`}
                className={`sprite-cell${b & (0x80 >> col) ? ' is-on' : ''}`}
                onClick={() => toggleBit(row, col)}
                aria-label={`row ${row}, pixel ${col}`}
              />
            )),
          )}
        </div>
        <pre className="sprite-bytes">
          {rows.map((b, i) => (
            <div key={i}>
              .byte %{bin8(b)} <span className="muted">; {hex2(b)}</span>
            </div>
          ))}
        </pre>
        <div className="sprite-rows">
          <button className="link" disabled={rows.length <= 1} onClick={() => setRows((r) => r.slice(0, -1))}>
            − row
          </button>
          <button className="link" disabled={rows.length >= 8} onClick={() => setRows((r) => [...r, 0])}>
            + row
          </button>
        </div>
      </div>

      <div className="sprite-screen">
        <PixelGrid screen={chip.screen()} />
        <div className="sprite-controls">
          <label>
            <code>SPR_X</code>{' '}
            <input type="number" min={0} max={63} value={x} onChange={clampTo(63, setX)} />
          </label>
          <label>
            <code>SPR_Y</code>{' '}
            <input type="number" min={0} max={31} value={y} onChange={clampTo(31, setY)} />
          </label>
          <button className="primary" onClick={draw}>
            DRAW
          </button>
          <button onClick={cls}>CLS</button>
        </div>
        <div className="sprite-controls">
          <label>
            <code>FONT</code>{' '}
            <select value={digit} onChange={(e) => setDigit(Number(e.target.value))}>
              {[...Array(16).keys()].map((d) => (
                <option key={d} value={d}>
                  {d.toString(16).toUpperCase()}
                </option>
              ))}
            </select>
          </label>
          <button onClick={drawDigit}>draw the digit</button>
        </div>
        <div className={`sprite-collide${last && chip.collide ? ' is-hit' : ''}`}>
          {last ? (
            <>
              {last}: <code>COLLIDE</code> = {chip.collide}
              {chip.collide ? ', a pixel was turned off' : ', no lit pixel was hit'}
            </>
          ) : (
            <span className="muted">Edit the sprite, then press DRAW. Press it twice to erase.</span>
          )}
        </div>
      </div>
    </div>
  )
}
