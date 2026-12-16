import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { LOAD_ADDRESS } from '../cc65/program'
import type { Chip } from '../machine/chip'
import type { Machine } from '../machine/machine'

const ADDR = 36
const HEAD = 14
const CELL = 16
const ROWS = 8
const BYTES = ROWS * 16
const W = ADDR + CELL * 16
const H = HEAD + CELL * ROWS

const hex = (v: number, digits = 2) => '$' + v.toString(16).toUpperCase().padStart(digits, '0')

/**
 * The program's symbols that name addresses: without the linker's own
 * (__CODE_LOAD__ and the like) and without the chip's constants.
 */
export function useSymbols(machine: Machine<Chip>) {
  const symbols = machine.loadedProgram?.symbols
  const builtIn = machine.def.symbols
  return useMemo(() => {
    const byName = new Map<string, number>()
    for (const [name, value] of symbols ?? []) {
      if (name.startsWith('__')) continue
      // The chip's small built-in symbols are constants (key codes, flag bits), not addresses.
      if (builtIn[name] === value && value < 0x100) continue
      byName.set(name, value)
    }
    const byAddr = new Map<number, string[]>()
    for (const [name, value] of byName) byAddr.set(value, [...(byAddr.get(value) ?? []), name])
    const sorted = [...byName].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    return { byName, byAddr, sorted }
  }, [symbols, builtIn])
}

export type Symbols = ReturnType<typeof useSymbols>

/** The pink corner that marks a byte where a label starts. */
export function drawLabelMark(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#ff8fd0'
  ctx.beginPath()
  ctx.moveTo(x + 1, y + 1)
  ctx.lineTo(x + 6, y + 1)
  ctx.lineTo(x + 1, y + 6)
  ctx.fill()
}

/** Reads "$0612", "0612", "0x612", "plan" or "plan+2"; null if it is none of these. */
export function resolveAddress(query: string, symbols: Map<string, number>): number | null {
  const m = /^\s*([A-Za-z_@.][\w@.]*|\$[0-9a-f]+|0x[0-9a-f]+|[0-9a-f]+)\s*(?:([+-])\s*(\$[0-9a-f]+|0x[0-9a-f]+|\d+))?\s*$/i.exec(
    query,
  )
  if (!m) return null
  const [, head, sign, offset] = m
  let addr = symbols.get(head) ?? null
  if (addr === null) {
    const digits = head.replace(/^(\$|0x)/i, '')
    if (!/^[0-9a-f]+$/i.test(digits)) return null
    addr = parseInt(digits, 16)
  }
  if (sign) {
    const n = /^(\$|0x)/i.test(offset) ? parseInt(offset.replace(/^(\$|0x)/i, ''), 16) : parseInt(offset, 10)
    addr += sign === '-' ? -n : n
  }
  return addr >= 0 && addr <= 0xffff ? addr : null
}

/** "plan+2" for the closest symbol at or below addr, at most `near` bytes below. */
function nearestSymbol(addr: number, { sorted }: Symbols, near: number): string | null {
  let best: [string, number] | null = null
  for (const entry of sorted) {
    if (entry[1] > addr) break
    best = entry
  }
  if (!best || addr - best[1] > near) return null
  return addr === best[1] ? best[0] : `${best[0]}+${addr - best[1]}`
}

/**
 * A hex dump of 128 bytes anywhere in memory. Type an address or a label to
 * go there. Bytes flash when they are written, and a mark shows where a label
 * starts. Hover or click a byte to read it, and the word that starts there.
 */
export function MemoryView({ machine }: { machine: Machine<Chip> }) {
  const symbols = useSymbols(machine)
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  const [hover, setHover] = useState<number | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  // A label is looked up again after every assembly, so the view follows it when the code moves.
  const target = query ? resolveAddress(query, symbols.byName) : LOAD_ADDRESS
  const base = Math.min((target ?? LOAD_ADDRESS) & 0xfff0, 0x10000 - BYTES)
  const selected = query && target !== null ? target : null

  const go = (q: string) => {
    setQuery(q)
    setDraft(q)
  }
  const page = (by: number) => go(hex(Math.max(0, Math.min(0x10000 - BYTES, base + by)), 4))

  useEffect(() => {
    const heat = new Float32Array(BYTES)
    let raf = 0
    const dpr = window.devicePixelRatio || 1
    const draw = () => {
      const ctx = canvas.current?.getContext('2d')
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, W, H)
        ctx.font = '9px ui-monospace, Menlo, monospace'
        ctx.textBaseline = 'middle'
        ctx.textAlign = 'center'
        ctx.fillStyle = '#6b7280'
        for (let i = 0; i < 16; i++) ctx.fillText(i.toString(16).toUpperCase(), ADDR + i * CELL + CELL / 2, HEAD / 2)
        ctx.textAlign = 'left'
        for (let r = 0; r < ROWS; r++) ctx.fillText(hex(base + r * 16, 4), 0, HEAD + r * CELL + CELL / 2)
        ctx.textAlign = 'center'
        for (let i = 0; i < BYTES; i++) {
          const addr = base + i
          if (machine.ramDirty[addr]) heat[i] = 1
          else heat[i] *= 0.94
          const v = machine.peek(addr)
          const x = ADDR + (i & 15) * CELL
          const y = HEAD + (i >> 4) * CELL
          const h = heat[i]
          ctx.fillStyle = h > 0.02 ? `rgba(255, 196, 64, ${0.15 + h * 0.75})` : v ? '#252a3a' : '#171a24'
          ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2)
          if (symbols.byAddr.has(addr)) drawLabelMark(ctx, x, y)
          if (addr === selected) {
            ctx.strokeStyle = '#ffc440'
            ctx.lineWidth = 1
            ctx.strokeRect(x + 0.5, y + 0.5, CELL - 1, CELL - 1)
          }
          ctx.fillStyle = h > 0.4 ? '#111' : v ? '#d8dcea' : '#3a3f52'
          ctx.fillText(v.toString(16).toUpperCase().padStart(2, '0'), x + CELL / 2, y + CELL / 2 + 0.5)
        }
      }
      // Writes to bytes out of view are old news by the time they scroll in.
      machine.ramDirty.fill(0)
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [machine, base, selected, symbols])

  const cellAt = (e: MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const col = Math.floor((e.clientX - r.left - ADDR) / CELL)
    const row = Math.floor((e.clientY - r.top - HEAD) / CELL)
    return col >= 0 && col < 16 && row >= 0 && row < ROWS ? base + row * 16 + col : null
  }

  const shown = hover ?? selected
  const invalid = query !== '' && target === null
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1

  return (
    <div className="mem">
      <div className="mem-nav">
        <button type="button" onClick={() => page(-BYTES)} disabled={base === 0} title="Previous 128 bytes">
          ‹
        </button>
        <LabelInput value={draft} onChange={setDraft} onGo={go} symbols={symbols} invalid={invalid} />
        <button type="button" onClick={() => page(BYTES)} disabled={base >= 0x10000 - BYTES} title="Next 128 bytes">
          ›
        </button>
      </div>

      <canvas
        ref={canvas}
        width={W * dpr}
        height={H * dpr}
        style={{ width: W, height: H }}
        className="mem-grid"
        onMouseMove={(e) => setHover(cellAt(e))}
        onMouseLeave={() => setHover(null)}
        onClick={(e) => {
          const addr = cellAt(e)
          if (addr !== null) go(hex(addr, 4))
        }}
      />

      <div className="mem-info">
        {invalid ? (
          <span className="bad">No address or label “{query}”</span>
        ) : shown === null ? (
          <span className="muted">Hover a byte to read it. Pink corners mark labels.</span>
        ) : (
          <ByteInfo machine={machine} addr={shown} symbols={symbols} />
        )}
      </div>
    </div>
  )
}

/**
 * The address box, with a list of the program's labels that narrows as you
 * type. Arrow keys move through the list, Enter goes to the highlighted label
 * (or to what was typed), Escape closes the list.
 */
function LabelInput({
  value,
  onChange,
  onGo,
  symbols,
  invalid,
}: {
  value: string
  onChange: (value: string) => void
  onGo: (query: string) => void
  symbols: Symbols
  invalid: boolean
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const list = useRef<HTMLUListElement>(null)

  // Match on the name part only, so "plan+2" still lists plan.
  const needle = value.split(/[+-]/)[0].trim().toLowerCase()
  const matches = symbols.sorted.filter(([name]) => name.toLowerCase().includes(needle))
  const shown = open && matches.length > 0

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const pick = (name: string) => {
    onGo(name)
    setOpen(false)
    setActive(-1)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!shown) {
        setOpen(true)
        return
      }
      const by = e.key === 'ArrowDown' ? 1 : -1
      setActive((a) => (a + by + matches.length) % matches.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (shown && matches[active]) pick(matches[active][0])
      else {
        onGo(value.trim())
        setOpen(false)
      }
    } else if (e.key === 'Escape' && shown) {
      e.preventDefault()
      setOpen(false)
    }
  }

  return (
    <div className="mem-combo">
      <input
        className={invalid ? 'invalid' : undefined}
        value={value}
        placeholder="address or label, e.g. plan+2"
        spellCheck={false}
        autoComplete="off"
        role="combobox"
        aria-label="Go to address or label"
        aria-expanded={shown}
        aria-controls="mem-labels"
        aria-activedescendant={shown && active >= 0 ? `mem-label-${active}` : undefined}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {shown && (
        <ul className="mem-labels" id="mem-labels" role="listbox" ref={list}>
          {matches.map(([name, addr], i) => (
            <li
              key={name}
              id={`mem-label-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'active' : undefined}
              // mousedown, not click: the input's blur would close the list first.
              onMouseDown={(e) => {
                e.preventDefault()
                pick(name)
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span>{name}</span>
              <span className="muted">{hex(addr, addr < 0x100 ? 2 : 4)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * One byte, read out: its address and label, its value, and the word that
 * starts there (with the label it points to). A label up to `near` bytes
 * below counts, as "plan+2".
 */
export function ByteInfo({
  machine,
  addr,
  symbols,
  near = 0xff,
}: {
  machine: Machine<Chip>
  addr: number
  symbols: Symbols
  near?: number
}) {
  const v = machine.peek(addr)
  const word = v | (machine.peek((addr + 1) & 0xffff) << 8)
  const here = nearestSymbol(addr, symbols, near)
  const points = symbols.byAddr.get(word)
  return (
    <>
      <div>
        <b>{hex(addr, addr < 0x100 ? 2 : 4)}</b>
        {here && <span className="mem-label"> {here}</span>} = {hex(v)} <span className="muted">({v})</span>
      </div>
      <div className="muted">
        word {hex(word, 4)}
        {points && (
          <>
            {' '}
            → <span className="mem-label">{points.join(', ')}</span>
          </>
        )}
      </div>
    </>
  )
}
