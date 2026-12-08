import type { ReactNode } from 'react'

const LINKS = [
  { href: '/', label: 'Editor' },
  { href: '/exercises', label: 'Exercises' },
  { href: '/lessons', label: 'Lessons' },
]

/** Header for the pages around the editor. */
export function PageHeader({ active, children }: { active: string; children?: ReactNode }) {
  return (
    <header>
      <a className="brand" href="/">
        Turtle <span>6502</span>
      </a>
      <nav className="site-nav">
        {LINKS.map((l) => (
          <a key={l.href} href={l.href} className={`nav-link${l.href === active ? ' is-active' : ''}`}>
            {l.label}
          </a>
        ))}
      </nav>
      {children}
    </header>
  )
}
