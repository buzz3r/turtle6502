// A jump in 8.8 fixed point, computed the way the variable-jump exercise's
// 6502 code does it, for the jump widget in the fixed-point lesson.

export interface JumpParams {
  /** Start speed in 1/256 pixels per frame; negative is up. */
  start: number
  /** Gravity while rising with the key held, in 1/256 pixels per frame per frame. */
  holdGravity: number
  /** Gravity otherwise. */
  fallGravity: number
  /** Frames the key is held, from the frame the jump starts. */
  holdFrames: number
}

/**
 * The height above the ground, in whole pixels, at the start of each frame from
 * the jump until the landing. Each frame: pick the gravity, speed += gravity,
 * position += speed, and land once falling at or below the ground.
 */
export function simulateJump(p: JumpParams, maxFrames = 400): number[] {
  // Position relative to the ground, in 1/256 pixels; negative is above it.
  let pos = 0
  let v = p.start
  const heights = [0]
  for (let f = 0; f < maxFrames; f++) {
    const held = f < p.holdFrames
    v += v < 0 && held ? p.holdGravity : p.fallGravity
    pos += v
    if (v >= 0 && pos >= 0) {
      heights.push(0)
      break
    }
    heights.push(-Math.floor(pos / 256))
  }
  return heights
}
