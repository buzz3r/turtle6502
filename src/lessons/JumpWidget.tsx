import { useState } from 'react'
import { simulateJump, type JumpParams } from './jump'

const PRESETS: { label: string; params: JumpParams }[] = [
  { label: 'the exercise', params: { start: -320, holdGravity: 0x10, fallGravity: 0x30, holdFrames: 26 } },
  { label: 'the NES game', params: { start: -1024, holdGravity: 0x20, fallGravity: 0x70, holdFrames: 40 } },
  { label: 'one gravity', params: { start: -320, holdGravity: 0x30, fallGravity: 0x30, holdFrames: 26 } },
]

/** 8.8 fixed point as a signed decimal, e.g. -320 → "−1.25". */
const px = (v: number) => (v < 0 ? '−' : '') + (Math.abs(v) / 256).toFixed(Math.abs(v) % 16 ? 3 : 2)
const hex = (v: number) => '$' + (v & 0xffff).toString(16).toUpperCase().padStart(4, '0')

function Slider(props: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  show: string
  onChange: (v: number) => void
}) {
  return (
    <label className="jump-slider">
      <span>
        {props.label}: <b>{props.show}</b>
      </span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  )
}

/** Set a jump's start speed and gravities, and see the arc when the key is held for a while or only tapped. */
export function JumpWidget() {
  const [p, setP] = useState<JumpParams>(PRESETS[0].params)
  const set = (k: keyof JumpParams) => (v: number) => setP((old) => ({ ...old, [k]: v }))

  const held = simulateJump(p)
  const tapped = simulateJump({ ...p, holdFrames: 1 })
  const frames = Math.max(held.length, tapped.length, 20)
  const top = Math.max(...held, ...tapped, 4)

  const W = 640
  const H = 220
  const pad = 24
  const xOf = (f: number) => pad + (f / (frames - 1)) * (W - 2 * pad)
  const yOf = (h: number) => H - pad - (h / top) * (H - 2 * pad)
  const path = (hs: number[]) => hs.map((h, f) => `${f ? 'L' : 'M'}${xOf(f).toFixed(1)},${yOf(h).toFixed(1)}`).join('')

  return (
    <div className="explorer jump-widget">
      <div className="ex-examples">
        {PRESETS.map((preset) => (
          <button key={preset.label} className="ex-chip" onClick={() => setP(preset.params)}>
            {preset.label}
          </button>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Height of the jump over time">
        <line className="be-axis" x1={pad} y1={yOf(0)} x2={W - pad} y2={yOf(0)} />
        <text className="be-small" x={pad} y={H - 6}>
          frames →
        </text>
        <text className="be-small" x={pad} y={14}>
          height: {Math.max(...held)} px held, {Math.max(...tapped)} px tapped
        </text>
        <path className="jump-tapped" d={path(tapped)} />
        <path className="jump-held" d={path(held)} />
        {p.holdFrames < held.length && (
          <circle className="jump-release" cx={xOf(p.holdFrames)} cy={yOf(held[p.holdFrames])} r={4} />
        )}
      </svg>
      <div className="jump-sliders">
        <Slider
          label="start speed"
          value={p.start}
          min={-1280}
          max={-64}
          step={16}
          show={`${px(p.start)} px/frame (${hex(p.start)})`}
          onChange={set('start')}
        />
        <Slider
          label="gravity while held"
          value={p.holdGravity}
          min={1}
          max={160}
          show={`${p.holdGravity}/256 ($${p.holdGravity.toString(16).toUpperCase()})`}
          onChange={set('holdGravity')}
        />
        <Slider
          label="gravity otherwise"
          value={p.fallGravity}
          min={1}
          max={160}
          show={`${p.fallGravity}/256 ($${p.fallGravity.toString(16).toUpperCase()})`}
          onChange={set('fallGravity')}
        />
        <Slider
          label="key held for"
          value={p.holdFrames}
          min={1}
          max={60}
          show={`${p.holdFrames} frames`}
          onChange={set('holdFrames')}
        />
      </div>
      <p className="muted">
        Yellow: the key held for {p.holdFrames} frames (the dot marks the release). Grey: the key only tapped, for 1
        frame. {held.length - 1} and {tapped.length - 1} frames in the air.
      </p>
    </div>
  )
}
