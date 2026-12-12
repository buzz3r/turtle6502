import { isSet } from '../exercises/chips'
import { PIXEL_H, PIXEL_W } from '../machine/pixel'

/** A small picture of a Pixel Chip exercise's goal screen, for the exercise list. */
export function PixelPreview({ goal }: { goal: Uint8Array | null }) {
  const pixels: { x: number; y: number }[] = []
  if (goal) {
    for (let y = 0; y < PIXEL_H; y++) for (let x = 0; x < PIXEL_W; x++) if (isSet(goal, x, y)) pixels.push({ x, y })
  }
  return (
    <svg className="preview" viewBox={`0 0 ${PIXEL_W} ${PIXEL_H}`} aria-hidden>
      {pixels.length === 0 && (
        <text x={PIXEL_W / 2} y={PIXEL_H / 2} textAnchor="middle" dominantBaseline="middle" style={{ fontSize: 8 }}>
          free play
        </text>
      )}
      {pixels.map(({ x, y }) => (
        <rect key={`${x},${y}`} x={x + 0.05} y={y + 0.05} width={0.9} height={0.9} fill="#e8f0e0" stroke="none" />
      ))}
    </svg>
  )
}
