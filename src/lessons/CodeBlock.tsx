import { highlightLine } from '../ui/highlight'

/**
 * Highlighted assembly, for lesson text. `symbols` are the chip's register
 * names (default: the Turtle Chip's).
 */
export function CodeBlock({ children, symbols }: { children: string; symbols?: Record<string, number> }) {
  const lines = children.replace(/^\n|\n\s*$/g, '').split('\n')
  return (
    <pre className="code-block">
      {lines.map((l, i) => (
        <div key={i}>{l ? highlightLine(l, symbols) : ' '}</div>
      ))}
    </pre>
  )
}
