import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Machine } from '../machine/machine'
import { KEYS, PALETTE, SCREEN_H, SCREEN_W, type Segment } from '../machine/turtle'

// The canvas is drawn at 4× so it stays sharp when CSS stretches it across a wide column.
const SCALE = 4

interface Props {
  machine: Machine
  /** The drawing of the reference solution; null without one. */
  goal: Segment[] | null
  showGoal: boolean
  /** Changes whenever the machine state may have changed. */
  tick: number
}

const KEY_CODES: Record<string, number> = {
  ArrowUp: KEYS.KEY_UP,
  ArrowDown: KEYS.KEY_DOWN,
  ArrowLeft: KEYS.KEY_LEFT,
  ArrowRight: KEYS.KEY_RIGHT,
  Enter: 13,
  Backspace: 8,
}

export function Screen({ machine, goal, showGoal, tick }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
    ctx.fillStyle = PALETTE[0]
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H)

    // A faint grid every 20 pixels helps to estimate distances.
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'
    ctx.lineWidth = 0.5
    ctx.beginPath()
    for (let x = 20; x < SCREEN_W; x += 20) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, SCREEN_H)
    }
    for (let y = 20; y < SCREEN_H; y += 20) {
      ctx.moveTo(0, y)
      ctx.lineTo(SCREEN_W, y)
    }
    ctx.stroke()

    ctx.lineCap = 'round'
    if (showGoal && goal?.length) {
      ctx.strokeStyle = 'rgba(255, 220, 120, 0.22)'
      ctx.lineWidth = 4
      ctx.beginPath()
      for (const s of goal) {
        ctx.moveTo(s.x1, s.y1)
        ctx.lineTo(s.x2, s.y2)
      }
      ctx.stroke()
    }

    ctx.lineWidth = 1.5
    for (const s of machine.chip.segments) {
      ctx.strokeStyle = PALETTE[s.color]
      ctx.beginPath()
      ctx.moveTo(s.x1, s.y1)
      ctx.lineTo(s.x2, s.y2)
      ctx.stroke()
    }

    drawTurtle(ctx, machine)
  }, [machine, goal, showGoal, tick])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      // Escape is wired to the CPU's NMI line, like RESTORE on the C64.
      e.preventDefault()
      machine.requestNmi()
      return
    }
    const code = KEY_CODES[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase().charCodeAt(0) & 0x7f : undefined)
    if (code === undefined) return
    e.preventDefault()
    machine.chip.pressKey(code)
  }

  return (
    <div className="screen-wrap">
      <canvas
        ref={canvas}
        className="screen"
        width={SCREEN_W * SCALE}
        height={SCREEN_H * SCALE}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setHover({
            x: Math.floor(((e.clientX - r.left) / r.width) * SCREEN_W),
            y: Math.floor(((e.clientY - r.top) / r.height) * SCREEN_H),
          })
        }}
        onMouseLeave={() => setHover(null)}
      />
      <div className="screen-info">
        <span>
          turtle x={Math.round(machine.chip.x)} y={Math.round(machine.chip.y)} heading={machine.chip.heading}
        </span>
        <span>{hover ? `mouse x=${hover.x} y=${hover.y}` : 'click the screen to send keys, Esc = NMI'}</span>
      </div>
    </div>
  )
}

function drawTurtle(ctx: CanvasRenderingContext2D, machine: Machine) {
  const t = machine.chip
  ctx.save()
  ctx.translate(t.x, t.y)
  ctx.rotate((t.heading / 256) * Math.PI * 2)
  ctx.beginPath()
  ctx.moveTo(0, -7)
  ctx.lineTo(5, 5)
  ctx.lineTo(0, 2.5)
  ctx.lineTo(-5, 5)
  ctx.closePath()
  ctx.lineWidth = 1
  ctx.strokeStyle = '#ffffff'
  ctx.fillStyle = t.penDown ? PALETTE[t.color] : 'rgba(0,0,0,0.4)'
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}
