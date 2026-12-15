import type { ReactNode } from 'react'
import { url } from '../paths'

const LINKS = [
  { route: '/editor', label: 'Editor' },
  { route: '/exercises', label: 'Exercises' },
  { route: '/lessons', label: 'Lessons' },
  { route: '/instructions', label: 'Instructions' },
  { route: '/playground', label: 'Playground' },
]

/** Header for the pages around the editor. `active` is a route like "/lessons". */
export function PageHeader({ active, children }: { active: string; children?: ReactNode }) {
  return (
    <header>
      <a className="brand" href={url()}>
        Turtle <span>6502</span>
      </a>
      <nav className="site-nav">
        {LINKS.map((l) => (
          <a key={l.route} href={url(l.route)} className={`nav-link${l.route === active ? ' is-active' : ''}`}>
            {l.label}
          </a>
        ))}
      </nav>
      {children}
    </header>
  )
}
