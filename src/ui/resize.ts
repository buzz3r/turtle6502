import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { loadJson } from '../storage'

/** A size the user chose, kept between visits; null until they choose one. */
export function useStoredSize(key: string) {
  const [size, setSize] = useState<number | null>(() => {
    const saved = loadJson<number | null>(key, null)
    return typeof saved === 'number' && Number.isFinite(saved) ? saved : null
  })
  useEffect(() => {
    if (size === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(size))
  }, [key, size])
  return [size, setSize] as const
}

type Limits = { size: number; min: number; max: number }

interface Options {
  axis: 'x' | 'y'
  label: string
  /** The current size and its limits, read when a drag or key press starts. */
  measure: () => Limits
  /** Gets the new size, or null to go back to the default (double-click). */
  onResize: (size: number | null) => void
  /** How far one arrow key press moves. */
  step: number
}

const clamp = ({ min, max }: Limits, size: number) => Math.round(Math.min(max, Math.max(min, size)))

/** Props for a drag handle: drag it, use the arrow keys, or double-click to reset. */
export function useResizeHandle({ axis, label, measure, onResize, step }: Options) {
  const drag = useRef<{ from: number; limits: Limits } | null>(null)
  const pos = (e: PointerEvent) => (axis === 'x' ? e.clientX : e.clientY)
  const [less, more] = axis === 'x' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
  const end = () => void (drag.current = null)

  return {
    role: 'separator',
    'aria-orientation': axis === 'x' ? 'vertical' : 'horizontal',
    'aria-label': label,
    tabIndex: 0,
    title: `${label}: drag, or double-click to reset`,
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = { from: pos(e), limits: measure() }
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current
      if (d) onResize(clamp(d.limits, d.limits.size + pos(e) - d.from))
    },
    onPointerUp: end,
    onPointerCancel: end,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const by = e.key === more ? step : e.key === less ? -step : 0
      if (!by) return
      e.preventDefault()
      const limits = measure()
      onResize(clamp(limits, limits.size + by))
    },
    onDoubleClick: () => onResize(null),
  } as const
}

export type ResizeHandle = ReturnType<typeof useResizeHandle>
