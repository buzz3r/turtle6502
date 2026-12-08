import { useId } from 'react'
import { bit, hex2, isLeft, shift, type ShiftOp } from './bits'

const CELL = 34
const STEP = 40
const BITS_X = 66 // left edge of bit 7
const TOP = 30 // y of the "before" row
const BOTTOM = 114 // y of the "after" row
const TEXT_X = 458
const WIDTH = 620

const bitX = (b: number) => BITS_X + (7 - b) * STEP
const mid = (x: number) => x + CELL / 2

interface Props {
  op: ShiftOp
  value: number
  /** Carry before the operation; only ROL and ROR use it. */
  carry?: 0 | 1
  /** Shown as "before" text, e.g. "low byte". */
  name?: string
}

/**
 * A byte before and after a shift or rotate: every bit moves one cell, one
 * bit leaves into the carry, and a 0 or the old carry comes in.
 */
export function ShiftDiagram({ op, value, carry = 0, name }: Props) {
  const id = useId()
  const left = isLeft(op)
  const rotate = op === 'ROL' || op === 'ROR'
  const after = shift(op, value, carry)
  const carryX = left ? 14 : bitX(0) + CELL + 12
  const outBit = left ? 7 : 0
  const inBit = left ? 0 : 7
  const arrow = `url(#${CSS.escape(id)}a)`
  const arrowIn = `url(#${CSS.escape(id)}b)`

  // Where the incoming bit enters the "after" row.
  const inY = BOTTOM + CELL / 2
  const inEdge = left ? bitX(0) + CELL + 2 : bitX(7) - 2
  let incoming
  if (rotate) {
    // From the old carry, over the top of the diagram, down into the free bit.
    const outside = left ? bitX(0) + CELL + 24 : bitX(7) - 24
    incoming = (
      <path
        className="sd-in"
        d={`M ${mid(carryX)} ${TOP} V 10 H ${outside} V ${inY} H ${inEdge}`}
        markerEnd={arrowIn}
      />
    )
  } else {
    const zeroX = left ? bitX(0) + CELL + 30 : bitX(7) - 30
    incoming = (
      <>
        <text className="sd-zero" x={zeroX} y={inY + 5} textAnchor="middle">
          0
        </text>
        <line className="sd-in" x1={left ? zeroX - 9 : zeroX + 9} y1={inY} x2={inEdge} y2={inY} markerEnd={arrowIn} />
      </>
    )
  }

  return (
    <figure className="shift-diagram">
      <svg viewBox={`0 0 ${WIDTH} ${BOTTOM + CELL + 8}`} role="img" aria-label={`${op} of ${hex2(value)}`}>
        <defs>
          <marker id={`${id}a`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" className="sd-head" />
          </marker>
          <marker id={`${id}b`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" className="sd-head-in" />
          </marker>
        </defs>

        {/* Bit numbers */}
        {Array.from({ length: 8 }, (_, i) => 7 - i).map((b) => (
          <text key={b} className="sd-index" x={mid(bitX(b))} y={TOP - 6} textAnchor="middle">
            {b}
          </text>
        ))}

        {/* Before */}
        {Array.from({ length: 8 }, (_, i) => 7 - i).map((b) => (
          <Cell key={b} x={bitX(b)} y={TOP} v={bit(value, b)} mark={b === outBit ? 'out' : undefined} />
        ))}
        {rotate && <Cell x={carryX} y={TOP} v={carry} carry mark="in" labelSide={left ? 'left' : 'right'} />}

        {/* Each bit moves one place */}
        {Array.from({ length: 8 }, (_, b) => {
          const to = b === outBit ? carryX : bitX(left ? b + 1 : b - 1)
          return (
            <line
              key={b}
              className={b === outBit ? 'sd-out' : 'sd-move'}
              x1={mid(bitX(b))}
              y1={TOP + CELL + 2}
              x2={mid(to)}
              y2={BOTTOM - 3}
              markerEnd={arrow}
            />
          )
        })}
        {incoming}

        {/* After */}
        {Array.from({ length: 8 }, (_, i) => 7 - i).map((b) => (
          <Cell key={b} x={bitX(b)} y={BOTTOM} v={bit(after.value, b)} mark={b === inBit ? 'in' : undefined} />
        ))}
        <Cell x={carryX} y={BOTTOM} v={after.carry} carry mark="out" labelSide={left ? 'left' : 'right'} />

        {/* Values */}
        <text className="sd-label" x={TEXT_X} y={TOP + 14}>
          {name ?? 'before'}
        </text>
        <text className="sd-value" x={TEXT_X} y={TOP + 32}>
          {hex2(value)} = {value}
          {rotate ? `, C = ${carry}` : ''}
        </text>
        <text className="sd-label" x={TEXT_X} y={BOTTOM + 14}>
          after {op}
        </text>
        <text className="sd-value" x={TEXT_X} y={BOTTOM + 32}>
          {hex2(after.value)} = {after.value}, C = {after.carry}
        </text>
      </svg>
    </figure>
  )
}

interface CellProps {
  x: number
  y: number
  v: 0 | 1
  carry?: boolean
  mark?: 'in' | 'out'
  /** Carry cells are labelled "C" on their outer side, away from the arrows. */
  labelSide?: 'left' | 'right'
}

function Cell({ x, y, v, carry, mark, labelSide }: CellProps) {
  return (
    <g className={`sd-cell${v ? ' is-one' : ''}${carry ? ' is-carry' : ''}${mark ? ` is-${mark}` : ''}`}>
      {carry && (
        <text
          className="sd-index"
          x={labelSide === 'left' ? x - 6 : x + CELL + 6}
          y={y + CELL / 2 + 4}
          textAnchor={labelSide === 'left' ? 'end' : 'start'}
        >
          C
        </text>
      )}
      <rect x={x} y={y} width={CELL} height={CELL} rx={carry ? CELL / 2 : 5} />
      <text x={mid(x)} y={y + CELL / 2 + 6} textAnchor="middle">
        {v}
      </text>
    </g>
  )
}
