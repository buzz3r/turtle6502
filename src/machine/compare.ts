// Compare two drawings pixel by pixel, with a little positional tolerance.

import { SCREEN_H, SCREEN_W, type Segment } from './turtle'

/** Rasterise segments into a bitmap: 0 = empty, otherwise color + 1. */
export function rasterize(segments: Segment[]): Uint8Array {
  const px = new Uint8Array(SCREEN_W * SCREEN_H)
  for (const s of segments) {
    let x0 = Math.round(s.x1)
    let y0 = Math.round(s.y1)
    const x1 = Math.round(s.x2)
    const y1 = Math.round(s.y2)
    const dx = Math.abs(x1 - x0)
    const dy = -Math.abs(y1 - y0)
    const sx = x0 < x1 ? 1 : -1
    const sy = y0 < y1 ? 1 : -1
    let err = dx + dy
    for (;;) {
      if (x0 >= 0 && x0 < SCREEN_W && y0 >= 0 && y0 < SCREEN_H) px[y0 * SCREEN_W + x0] = s.color + 1
      if (x0 === x1 && y0 === y1) break
      const e2 = 2 * err
      if (e2 >= dy) {
        err += dy
        x0 += sx
      }
      if (e2 <= dx) {
        err += dx
        y0 += sy
      }
    }
  }
  return px
}

export interface DrawingDiff {
  /** Goal pixels with no matching drawn pixel nearby. */
  missing: number
  /** Drawn pixels with no matching goal pixel nearby. */
  extra: number
  goalPixels: number
  match: boolean
}

export function compareDrawings(
  actual: Segment[],
  goal: Segment[],
  { tolerance = 1, matchColor = false } = {},
): DrawingDiff {
  const a = rasterize(actual)
  const g = rasterize(goal)
  const near = (bitmap: Uint8Array, x: number, y: number, value: number) => {
    for (let yy = y - tolerance; yy <= y + tolerance; yy++) {
      if (yy < 0 || yy >= SCREEN_H) continue
      for (let xx = x - tolerance; xx <= x + tolerance; xx++) {
        if (xx < 0 || xx >= SCREEN_W) continue
        const v = bitmap[yy * SCREEN_W + xx]
        if (v && (!matchColor || v === value)) return true
      }
    }
    return false
  }

  let missing = 0
  let extra = 0
  let goalPixels = 0
  for (let y = 0; y < SCREEN_H; y++) {
    for (let x = 0; x < SCREEN_W; x++) {
      const i = y * SCREEN_W + x
      if (g[i]) {
        goalPixels++
        if (!near(a, x, y, g[i])) missing++
      }
      if (a[i] && !near(g, x, y, a[i])) extra++
    }
  }
  return { missing, extra, goalPixels, match: missing === 0 && extra === 0 }
}
