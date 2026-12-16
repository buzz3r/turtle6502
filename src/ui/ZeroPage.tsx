import { useEffect, useRef, useState, type MouseEvent } from 'react'
import type { Chip } from '../machine/chip'
import type { Machine } from '../machine/machine'
import { ByteInfo, drawLabelMark, useSymbols } from './MemoryView'

const CELL = 18
const HEAD = 16
const SIZE = HEAD + CELL * 16

/**
 * A 16x16 view of the zero page. Bytes flash when they are written, and a
 * corner marks where a label starts. Hover a byte to read it.
 */
export function ZeroPage({ machine }: { machine: Machine<Chip> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const symbols = useSymbols(machine)
  const [hover, setHover] = useState<number | null>(null)

  useEffect(() => {
    const heat = new Float32Array(256)
    let raf = 0
    const dpr = window.devicePixelRatio || 1
    const draw = () => {
      const ctx = canvas.current?.getContext('2d')
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, SIZE, SIZE)
        ctx.font = '9px ui-monospace, Menlo, monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = '#6b7280'
        for (let i = 0; i < 16; i++) {
          ctx.fillText(i.toString(16).toUpperCase(), HEAD + i * CELL + CELL / 2, HEAD / 2)
          ctx.fillText(i.toString(16).toUpperCase() + '0', HEAD / 2, HEAD + i * CELL + CELL / 2)
        }
        for (let i = 0; i < 256; i++) {
          if (machine.zpDirty[i]) {
            heat[i] = 1
            machine.zpDirty[i] = 0
          } else heat[i] *= 0.94
          const v = machine.ram[i]
          const x = HEAD + (i & 15) * CELL
          const y = HEAD + (i >> 4) * CELL
          const h = heat[i]
          ctx.fillStyle = h > 0.02 ? `rgba(255, 196, 64, ${0.15 + h * 0.75})` : v ? '#252a3a' : '#171a24'
          ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2)
          if (symbols.byAddr.has(i)) drawLabelMark(ctx, x, y)
          ctx.fillStyle = h > 0.4 ? '#111' : v ? '#d8dcea' : '#3a3f52'
          ctx.fillText(v.toString(16).toUpperCase().padStart(2, '0'), x + CELL / 2, y + CELL / 2 + 0.5)
        }
      }
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [machine, symbols])

  const cellAt = (e: MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const col = Math.floor((e.clientX - r.left - HEAD) / CELL)
    const row = Math.floor((e.clientY - r.top - HEAD) / CELL)
    return col >= 0 && col < 16 && row >= 0 && row < 16 ? row * 16 + col : null
  }

  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
  return (
    <div className="mem">
      <canvas
        ref={canvas}
        width={SIZE * dpr}
        height={SIZE * dpr}
        style={{ width: SIZE, height: SIZE }}
        className="zp"
        onMouseMove={(e) => setHover(cellAt(e))}
        onMouseLeave={() => setHover(null)}
      />
      <div className="mem-info">
        {hover === null ? (
          <span className="muted">Hover a byte to read it. Pink corners mark labels.</span>
        ) : (
          // Zero page variables are a byte or two: "vector+1" helps, "posx+14" would mislead.
          <ByteInfo machine={machine} addr={hover} symbols={symbols} near={1} />
        )}
      </div>
    </div>
  )
}
