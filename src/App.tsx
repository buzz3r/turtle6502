import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { assembleProgram, checkExercise, goalSegments, type CheckResult } from './exercises/check'
import { EXERCISES, type Exercise } from './exercises/exercises'
import { Machine } from './machine/machine'
import { CYCLES_PER_FRAME } from './machine/turtle'
import { CpuPanel } from './ui/CpuPanel'
import { Editor } from './ui/Editor'
import { IoPanel } from './ui/IoPanel'
import { Screen } from './ui/Screen'
import { ZeroPage } from './ui/ZeroPage'

type Speed = { label: string; ips: number } | { label: string; cyclesPerFrame: number }

const SPEEDS: Speed[] = [
  { label: '1 instruction / s', ips: 1 },
  { label: '4 instructions / s', ips: 4 },
  { label: '20 instructions / s', ips: 20 },
  { label: '200 instructions / s', ips: 200 },
  { label: '1 MHz (real time)', cyclesPerFrame: CYCLES_PER_FRAME },
  { label: 'Turbo', cyclesPerFrame: 2_000_000 },
]
const DEFAULT_SPEED = 2

const STORAGE = { exercise: 'turtle6502.exercise', sources: 'turtle6502.sources', solved: 'turtle6502.solved' }

function loadJson<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') as T
  } catch {
    return fallback
  }
}

export default function App() {
  const machine = useMemo(() => new Machine(), [])
  const [exId, setExId] = useState(() => {
    const saved = localStorage.getItem(STORAGE.exercise)
    return EXERCISES.some((e) => e.id === saved) ? saved! : EXERCISES[0].id
  })
  const exIndex = EXERCISES.findIndex((e) => e.id === exId)
  const ex: Exercise = EXERCISES[exIndex]
  const [sources, setSources] = useState<Record<string, string>>(() => loadJson(STORAGE.sources, {}))
  const [solved, setSolved] = useState<Record<string, boolean>>(() => loadJson(STORAGE.solved, {}))
  const source = sources[ex.id] ?? ex.starter
  const asm = useMemo(() => assembleProgram(source), [source])
  const goal = useMemo(() => goalSegments(ex), [ex])

  /** The source text currently loaded into the machine. */
  const [loaded, setLoaded] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(ex.defaultSpeed ?? DEFAULT_SPEED)
  const [tick, setTick] = useState(0)
  const [check, setCheck] = useState<CheckResult | null>(null)
  const [showGoal, setShowGoal] = useState(true)
  const redraw = () => setTick((t) => t + 1)
  const isLoaded = loaded === source

  useEffect(() => localStorage.setItem(STORAGE.exercise, exId), [exId])
  useEffect(() => localStorage.setItem(STORAGE.sources, JSON.stringify(sources)), [sources])
  useEffect(() => localStorage.setItem(STORAGE.solved, JSON.stringify(solved)), [solved])

  const load = useCallback(() => {
    machine.load(asm)
    setLoaded(source)
    setCheck(null)
    redraw()
  }, [machine, asm, source])

  // Switching exercises: stop and load the new program.
  useEffect(() => {
    setRunning(false)
    setSpeed(ex.defaultSpeed ?? DEFAULT_SPEED)
    load()
  }, [ex.id]) // only on exercise change; `load` is recreated on every edit

  const afterHalt = useCallback(() => {
    setRunning(false)
    if (!ex.solution) return
    const result = checkExercise(ex, source)
    setCheck(result)
    if (result.passed) setSolved((s) => ({ ...s, [ex.id]: true }))
  }, [ex, source])

  const afterHaltRef = useRef(afterHalt)
  useEffect(() => {
    afterHaltRef.current = afterHalt
  }, [afterHalt])

  // The run loop: executes instructions on every animation frame.
  useEffect(() => {
    if (!running) return
    const sp = SPEEDS[speed]
    let raf = 0
    let last = performance.now()
    let budget = 1 // run the first instruction right away
    const frame = (now: number) => {
      if ('ips' in sp) {
        budget += ((now - last) / 1000) * sp.ips
        let n = Math.floor(budget)
        budget -= n
        while (n-- > 0 && machine.step());
      } else {
        machine.runCycles(sp.cyclesPerFrame)
      }
      last = now
      redraw()
      if (machine.halted) afterHaltRef.current()
      else raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [running, speed, machine])

  /** Make sure the machine holds the current code. Returns false if it doesn't assemble. */
  const prepare = () => {
    if (!asm.ok) return false
    if (!isLoaded) load()
    return true
  }

  const onRun = () => {
    if (running) return setRunning(false)
    if (!prepare()) return
    if (machine.halted) {
      machine.reset()
      setCheck(null)
    }
    setRunning(true)
  }

  const onStep = () => {
    if (!prepare()) return
    setRunning(false)
    if (machine.halted) return
    machine.step()
    if (machine.halted) afterHalt()
    redraw()
  }

  const onReset = () => {
    setRunning(false)
    if (asm.ok) load()
  }

  const onCheck = () => {
    const result = checkExercise(ex, source)
    setCheck(result)
    if (result.passed) setSolved((s) => ({ ...s, [ex.id]: true }))
  }

  const onEdit = (value: string) => {
    setSources((s) => ({ ...s, [ex.id]: value }))
    setRunning(false)
    setCheck(null)
  }

  const goTo = (index: number) => {
    const next = EXERCISES[Math.max(0, Math.min(EXERCISES.length - 1, index))]
    setExId(next.id)
  }

  // Keyboard shortcuts: Ctrl/Cmd+Enter = run/pause, F10 = step.
  const shortcuts = useRef({ onRun, onStep })
  useEffect(() => {
    shortcuts.current = { onRun, onStep }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        shortcuts.current.onRun()
      } else if (e.key === 'F10') {
        e.preventDefault()
        shortcuts.current.onStep()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const currentLine = isLoaded && !(machine.halted?.reason === 'rts') ? machine.currentLine : undefined

  return (
    <div className="app">
      <header>
        <div className="brand">
          Turtle <span>6502</span>
        </div>
        <nav>
          <button onClick={() => goTo(exIndex - 1)} disabled={exIndex === 0} aria-label="Previous exercise">
            ←
          </button>
          <select value={exId} onChange={(e) => setExId(e.target.value)}>
            {EXERCISES.map((e, i) => (
              <option key={e.id} value={e.id}>
                {solved[e.id] ? '✓ ' : ''}
                {i + 1}. {e.title}
              </option>
            ))}
          </select>
          <button onClick={() => goTo(exIndex + 1)} disabled={exIndex === EXERCISES.length - 1} aria-label="Next exercise">
            →
          </button>
        </nav>
        <div className="progress">
          {Object.values(solved).filter(Boolean).length} / {EXERCISES.filter((e) => e.solution).length} solved
        </div>
      </header>

      <main>
        <div className="col col-left">
          <section className="panel task">
            <div className="lesson">Lesson {ex.lesson}</div>
            <h2>
              {ex.title} {solved[ex.id] && <span className="solved-badge">✓ solved</span>}
            </h2>
            <Description text={ex.description} />
            <Constraints ex={ex} />
            {ex.solution && (
              <details className="solution">
                <summary>Show a solution</summary>
                <pre>{ex.solution}</pre>
              </details>
            )}
          </section>

          <Editor value={source} onChange={onEdit} currentLine={currentLine} errors={asm.errors} />

          <div className={`asm-status${asm.ok ? '' : ' has-errors'}`}>
            {asm.ok ? (
              <span>
                ✓ Assembled: {asm.size} bytes at ${asm.entry.toString(16).toUpperCase().padStart(4, '0')}
                {!isLoaded && <span className="muted"> · changed, Run or Step loads it</span>}
              </span>
            ) : (
              <ul>
                {asm.errors.map((e) => (
                  <li key={e.line}>
                    <b>Line {e.line}:</b> {e.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="actions-secondary">
            <button className="link" onClick={() => onEdit(ex.starter)} disabled={source === ex.starter}>
              Start over with the starter code
            </button>
          </div>
        </div>

        <div className="col col-mid">
          <Screen machine={machine} goal={goal} showGoal={showGoal} tick={tick} />

          <div className="controls">
            <button className="primary" onClick={onRun} disabled={!asm.ok} title="Ctrl/Cmd + Enter">
              {running ? '❚❚ Pause' : '▶ Run'}
            </button>
            <button onClick={onStep} disabled={!asm.ok} title="F10">
              Step
            </button>
            <button onClick={onReset} disabled={!asm.ok}>
              Reset
            </button>
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Speed">
              {SPEEDS.map((s, i) => (
                <option key={s.label} value={i}>
                  {s.label}
                </option>
              ))}
            </select>
            {goal.length > 0 && (
              <label className="toggle">
                <input type="checkbox" checked={showGoal} onChange={(e) => setShowGoal(e.target.checked)} /> Show goal
              </label>
            )}
            {ex.solution && (
              <button onClick={onCheck} disabled={!asm.ok} className="push-right">
                Check
              </button>
            )}
          </div>

          {machine.halted && isLoaded && <div className="halt">{machine.halted.message}</div>}

          {check && (
            <section className={`panel check ${check.passed ? 'passed' : 'failed'}`}>
              <h3>{check.passed ? 'Solved!' : 'Not quite yet'}</h3>
              <ul>
                {check.items.map((item, i) => (
                  <li key={i} className={item.ok ? 'ok' : 'bad'}>
                    {item.ok ? '✓' : '✗'} {item.text}
                  </li>
                ))}
              </ul>
              {check.passed && exIndex < EXERCISES.length - 1 && (
                <button className="primary" onClick={() => goTo(exIndex + 1)}>
                  Next exercise →
                </button>
              )}
            </section>
          )}
        </div>

        <div className="col col-right">
          <CpuPanel machine={machine} />
          <IoPanel machine={machine} />
          <ZeroPage machine={machine} />
        </div>
      </main>
    </div>
  )
}

function Description({ text }: { text: string }) {
  return (
    <div className="description">
      {text.split(/\n\s*\n/).map((para, i) => (
        <p key={i}>
          {para.split(/(`[^`]+`)/).map((part, j) =>
            part.startsWith('`') ? <code key={j}>{part.slice(1, -1)}</code> : part,
          )}
        </p>
      ))}
    </div>
  )
}

function Constraints({ ex }: { ex: Exercise }) {
  const chips: string[] = []
  if (ex.maxBytes !== undefined) chips.push(`≤ ${ex.maxBytes} bytes`)
  if (ex.maxCycles !== undefined) chips.push(`≤ ${ex.maxCycles} cycles`)
  if (ex.matchColor) chips.push('colors must match')
  for (const r of ex.rules ?? []) chips.push(r.description)
  if (!chips.length) return null
  return (
    <div className="chips">
      {chips.map((c) => (
        <span key={c} className="chip">
          {c}
        </span>
      ))}
    </div>
  )
}
