import { useEffect, useRef, type KeyboardEvent } from 'react'
import type { Machine } from '../machine/machine'
import { PIXEL_H, PIXEL_W, type PixelChip } from '../machine/pixel'

const SCALE = 10
const BACKGROUND = '#101018'
const LIT = '#e8f0e0'
const GOAL = 'rgba(255, 220, 120, 0.28)'

interface Props {
  machine: Machine<PixelChip>
  /** The screen the reference solution leaves (256 bytes); null without one. */
  goal: Uint8Array | null
  showGoal: boolean
  /** Changes whenever the machine state may have changed. */
  tick: number
  /** The program is running: the sound timer may beep. */
  running?: boolean
}

/**
 * Keyboard to keypad, by physical key position, so the 4×4 block on the left
 * of the keyboard is the keypad. The arrow keys and space press the keys games
 * usually use for directions and fire.
 */
const KEY_MAP: Record<string, number> = {
  Digit1: 0x1, Digit2: 0x2, Digit3: 0x3, Digit4: 0xc,
  KeyQ: 0x4, KeyW: 0x5, KeyE: 0x6, KeyR: 0xd,
  KeyA: 0x7, KeyS: 0x8, KeyD: 0x9, KeyF: 0xe,
  KeyZ: 0xa, KeyX: 0x0, KeyC: 0xb, KeyV: 0xf,
  ArrowUp: 0x2, ArrowLeft: 0x4, ArrowRight: 0x6, ArrowDown: 0x8, Space: 0x5,
}

export function PixelScreen({ machine, goal, showGoal, tick, running = false }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const chip = machine.chip

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
    ctx.fillStyle = BACKGROUND
    ctx.fillRect(0, 0, PIXEL_W, PIXEL_H)

    // A faint grid every 8 pixels: one byte of the screen per cell.
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'
    ctx.lineWidth = 0.08
    ctx.beginPath()
    for (let x = 8; x < PIXEL_W; x += 8) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, PIXEL_H)
    }
    for (let y = 8; y < PIXEL_H; y += 8) {
      ctx.moveTo(0, y)
      ctx.lineTo(PIXEL_W, y)
    }
    ctx.stroke()

    const gap = 0.06
    for (let y = 0; y < PIXEL_H; y++) {
      for (let x = 0; x < PIXEL_W; x++) {
        const lit = chip.pixel(x, y)
        const wanted = showGoal && goal && (goal[y * 8 + (x >> 3)] & (0x80 >> (x & 7))) !== 0
        if (!lit && !wanted) continue
        ctx.fillStyle = lit ? LIT : GOAL
        ctx.fillRect(x + gap, y + gap, 1 - 2 * gap, 1 - 2 * gap)
      }
    }
  }, [chip, goal, showGoal, tick])

  useBeep(running && chip.sound > 0)

  const onKey = (e: KeyboardEvent, down: boolean) => {
    if (down && e.key === 'Escape') {
      // Escape is wired to the CPU's NMI line, as on the Turtle Chip.
      e.preventDefault()
      machine.requestNmi()
      return
    }
    const key = KEY_MAP[e.code]
    if (key === undefined || e.metaKey || e.ctrlKey) return
    e.preventDefault()
    if (!e.repeat) chip.setKey(key, down)
  }

  const held = [...Array(16).keys()].filter((k) => chip.keys & (1 << k)).map((k) => k.toString(16).toUpperCase())

  return (
    <div className="screen-wrap">
      <canvas
        ref={canvas}
        className="screen is-pixel"
        width={PIXEL_W * SCALE}
        height={PIXEL_H * SCALE}
        tabIndex={0}
        onKeyDown={(e) => onKey(e, true)}
        onKeyUp={(e) => onKey(e, false)}
        onBlur={() => {
          for (let k = 0; k < 16; k++) chip.setKey(k, false)
        }}
      />
      <div className="screen-info">
        <span>keys held: {held.length ? held.join(' ') : '–'}</span>
        <span>keypad: 1234 / QWER / ASDF / ZXCV · arrows = 2 4 6 8 · space = 5 · Esc = NMI</span>
      </div>
    </div>
  )
}

/** A square-wave beep while `on` is true. */
function useBeep(on: boolean) {
  const audio = useRef<{ ctx: AudioContext; gain: GainNode } | null>(null)

  useEffect(() => {
    if (on && !audio.current) {
      const ctx = new AudioContext()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'square'
      osc.frequency.value = 440
      gain.gain.value = 0
      osc.connect(gain).connect(ctx.destination)
      osc.start()
      audio.current = { ctx, gain }
    }
    const a = audio.current
    if (a) a.gain.gain.setTargetAtTime(on ? 0.04 : 0, a.ctx.currentTime, 0.005)
  }, [on])

  useEffect(
    () => () => {
      void audio.current?.ctx.close()
      audio.current = null
    },
    [],
  )
}
