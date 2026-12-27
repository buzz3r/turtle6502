// Breakpoints are kept as source lines. When the text changes, they follow
// the lines they were set on.

/**
 * Move breakpoints (1-based lines) from `before` to `after`: lines above and
 * below the edited part keep their breakpoints and shift with the text; a
 * breakpoint inside the edited part stays on its line while that line still
 * belongs to it, and goes away with lines that were deleted.
 */
export function moveBreakpoints(breakpoints: ReadonlySet<number>, before: string, after: string): Set<number> {
  if (breakpoints.size === 0 || before === after) return new Set(breakpoints)
  const a = before.split('\n')
  const b = after.split('\n')
  let prefix = 0
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++
  let suffix = 0
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  )
    suffix++
  const moved = new Set<number>()
  for (const line of breakpoints) {
    const i = line - 1
    if (i < prefix) moved.add(line)
    else if (i >= a.length - suffix) moved.add(line + b.length - a.length)
    else if (i < b.length - suffix) moved.add(line)
  }
  return moved
}

/** The addresses of the instructions on the given lines. */
export function breakpointAddresses(addrToLine: Map<number, number>, lines: ReadonlySet<number>): Set<number> {
  const addrs = new Set<number>()
  for (const [addr, line] of addrToLine) if (lines.has(line)) addrs.add(addr)
  return addrs
}
