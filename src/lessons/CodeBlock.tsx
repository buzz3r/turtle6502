import { highlightLine } from '../ui/highlight'

/** Highlighted assembly, for lesson text. */
export function CodeBlock({ children }: { children: string }) {
  const lines = children.replace(/^\n|\n\s*$/g, '').split('\n')
  return (
    <pre className="code-block">
      {lines.map((l, i) => (
        <div key={i}>{l ? highlightLine(l) : ' '}</div>
      ))}
    </pre>
  )
}
