import { PALETTE, SCREEN_H, SCREEN_W, type Segment } from '../machine/turtle'

/** A small drawing of an exercise's goal, for the exercise list. */
export function TurtlePreview({ goal }: { goal: Segment[] | null }) {
  const segments = goal ?? []
  return (
    <svg className="preview" viewBox={`0 0 ${SCREEN_W} ${SCREEN_H}`} aria-hidden>
      {segments.length === 0 && (
        <text x={SCREEN_W / 2} y={SCREEN_H / 2} textAnchor="middle" dominantBaseline="middle">
          free play
        </text>
      )}
      {segments.map((s, i) => (
        <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={PALETTE[s.color]} />
      ))}
    </svg>
  )
}
