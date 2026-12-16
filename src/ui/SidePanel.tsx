import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { loadJson, STORAGE } from '../storage'

export type SideSection = {
  id: string
  title: string
  /** Shown after the title, e.g. an address range. */
  note?: string
  content: ReactNode
}

type SideState = { open: boolean; collapsed: Record<string, boolean> }

/** Below this width the open side menu floats over the page instead of taking a column. */
const NARROW = '(max-width: 1400px)'

function initialState(): SideState {
  const saved = loadJson<Partial<SideState> | null>(STORAGE.side, null)
  return {
    open: saved?.open ?? !window.matchMedia(NARROW).matches,
    collapsed: saved?.collapsed ?? {},
  }
}

/**
 * A side menu with collapsible sections. Closed, it shrinks to a thin rail
 * with one button per section. Sections stay mounted while hidden, so views
 * that track changes over time (written registers, zero-page heat) keep going.
 */
export function SidePanel({ sections }: { sections: SideSection[] }) {
  const [state, setState] = useState(initialState)
  const { open, collapsed } = state
  const refs = useRef<Record<string, HTMLElement | null>>({})
  const [scrollTo, setScrollTo] = useState<string | null>(null)

  useEffect(() => localStorage.setItem(STORAGE.side, JSON.stringify(state)), [state])

  useEffect(() => {
    if (!scrollTo) return
    refs.current[scrollTo]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    setScrollTo(null)
  }, [scrollTo])

  // Escape closes the menu when it floats over the page, unless something inside used it
  // (and called preventDefault), like closing a suggestion list.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && window.matchMedia(NARROW).matches) setState((s) => ({ ...s, open: false }))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // Where the floating menu starts, measured from the top of its container: the part
  // of the page in view when it opened. It scrolls with the page from there.
  const asideRef = useRef<HTMLElement>(null)
  const [top, setTop] = useState(0)
  const placeInView = () => {
    const container = asideRef.current?.parentElement
    setTop(container ? Math.max(0, -container.getBoundingClientRect().top) : 0)
  }

  const setOpen = (value: boolean) => {
    if (value) placeInView()
    setState((s) => ({ ...s, open: value }))
  }
  const toggleSection = (id: string) =>
    setState((s) => ({ ...s, collapsed: { ...s.collapsed, [id]: !s.collapsed[id] } }))
  /** From the rail: open the menu with this section expanded. */
  const show = (id: string) => {
    if (!open) placeInView()
    setState((s) => ({ open: true, collapsed: { ...s.collapsed, [id]: false } }))
    setScrollTo(id)
  }

  return (
    <aside ref={asideRef} className={`side ${open ? 'open' : 'closed'}`}>
      <div className="side-rail">
        <button className="side-toggle" onClick={() => setOpen(true)} aria-expanded={open} title="Show side menu">
          «
        </button>
        {sections.map((s) => (
          <button key={s.id} className="side-rail-item" onClick={() => show(s.id)} title={`Show ${s.title}`}>
            {s.title}
          </button>
        ))}
      </div>

      <div className="side-body" hidden={!open} style={{ '--side-top': `${top}px` } as CSSProperties}>
        <div className="side-bar">
          <button className="side-toggle" onClick={() => setOpen(false)} aria-expanded={open} title="Hide side menu">
            »
          </button>
        </div>
        {sections.map((s) => {
          const expanded = !collapsed[s.id]
          return (
            <section key={s.id} className="panel side-section" ref={(el) => void (refs.current[s.id] = el)}>
              <h3>
                <button
                  className="side-head"
                  onClick={() => toggleSection(s.id)}
                  aria-expanded={expanded}
                  aria-controls={`side-${s.id}`}
                >
                  <span className={`chevron${expanded ? ' down' : ''}`}>▸</span>
                  {s.title}
                  {s.note && <span className="muted">{s.note}</span>}
                </button>
              </h3>
              <div id={`side-${s.id}`} className="side-content" hidden={!expanded}>
                {s.content}
              </div>
            </section>
          )
        })}
      </div>
    </aside>
  )
}
