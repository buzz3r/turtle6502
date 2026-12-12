import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AsmResult } from './asm/assembler'
import { assembleProgram, checkProgram, goalOf, hasGoal, type CheckResult } from './exercises/check'
import { CHIPS, chipIdOf } from './exercises/chips'
import { EXERCISES, type Exercise } from './exercises/exercises'
import { CYCLES_PER_FRAME } from './machine/chip'
import { Machine } from './machine/machine'
import { VIEWS } from './ui/chipViews'
import { CpuPanel } from './ui/CpuPanel'
import { Editor } from './ui/Editor'
import { mnemonicOf } from './emu/mnemonics'
import { InstructionTip } from './ui/InstructionTip'
import { SidePanel } from './ui/SidePanel'
import { ZeroPage } from './ui/ZeroPage'
import { exerciseUrl, loadJson, STORAGE } from './storage'
import { url } from './paths'
import { findLesson, lessonUrl } from './lessons/lessons'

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

type AssemblerKind = 'ca65' | 'builtin'

/** Delay before re-assembling with ca65 after an edit. */
const CA65_DEBOUNCE_MS = 120

const isExercise = (id: string | null): id is string => EXERCISES.some((e) => e.id === id)

export default function App() {
  // A link like /?exercise=sos wins over the last exercise you worked on.
  const [exId, setExId] = useState(() => {
    const linked = new URLSearchParams(location.search).get('exercise')
    if (isExercise(linked)) return linked
    const saved = localStorage.getItem(STORAGE.exercise)
    return isExercise(saved) ? saved : EXERCISES[0].id
  })
  const exIndex = EXERCISES.findIndex((e) => e.id === exId)
  const ex: Exercise = EXERCISES[exIndex]
  const [sources, setSources] = useState<Record<string, string>>(() => loadJson(STORAGE.sources, {}))
  const [solved, setSolved] = useState<Record<string, boolean>>(() => loadJson(STORAGE.solved, {}))
  const source = sources[ex.id] ?? ex.starter
  const goal = useMemo(() => goalOf(ex), [ex])

  // --- The chip the exercise runs on -------------------------------------------
  const chipId = chipIdOf(ex)
  const chip = CHIPS[chipId]
  const view = VIEWS[chipId]
  // A new machine only when the chip changes; exercises on the same chip share it.
  const machine = useMemo(() => new Machine(chip.def), [chip])

  // --- Assembling ------------------------------------------------------------
  const [assembler, setAssembler] = useState<AssemblerKind>(() =>
    localStorage.getItem(STORAGE.assembler) === 'builtin' ? 'builtin' : 'ca65',
  )
  const [ca65, setCa65] = useState<{ source: string; chipId: string; result: AsmResult } | null>(null)
  const [ca65Error, setCa65Error] = useState<string | null>(null)
  const builtinAsm = useMemo(() => assembleProgram(source, chip.def), [source, chip])

  useEffect(() => {
    if (assembler !== 'ca65') return
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const { assembleWithCa65 } = await import('./cc65/cc65')
        const result = await assembleWithCa65(source, chip.def)
        if (!cancelled) setCa65({ source, chipId: chip.def.id, result })
      } catch (e) {
        if (cancelled) return
        setCa65Error(e instanceof Error ? e.message : String(e))
        setAssembler('builtin')
      }
    }, CA65_DEBOUNCE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [source, assembler, chip])

  /** The current source, assembled; null while ca65 is still working on it. */
  const asm: AsmResult | null =
    assembler === 'builtin'
      ? builtinAsm
      : ca65?.source === source && ca65.chipId === chip.def.id
        ? ca65.result
        : null
  /** What the editor shows: the latest result, possibly a moment old while typing. */
  const shownAsm: AsmResult | null = assembler === 'builtin' ? builtinAsm : (ca65?.result ?? null)

  /** The source text currently loaded into the machine. */
  const [loaded, setLoaded] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(ex.defaultSpeed ?? DEFAULT_SPEED)
  const [tick, setTick] = useState(0)
  const [check, setCheck] = useState<CheckResult | null>(null)
  const [showGoal, setShowGoal] = useState(true)
  const redraw = () => setTick((t) => t + 1)
  const isLoaded = loaded === source

  useEffect(() => {
    localStorage.setItem(STORAGE.exercise, exId)
    // Keep the address bar in step, so the current exercise can be linked.
    const url = exerciseUrl(exId)
    if (location.pathname + location.search !== url) history.replaceState(null, '', url)
  }, [exId])
  useEffect(() => localStorage.setItem(STORAGE.sources, JSON.stringify(sources)), [sources])
  useEffect(() => localStorage.setItem(STORAGE.solved, JSON.stringify(solved)), [solved])
  useEffect(() => localStorage.setItem(STORAGE.assembler, assembler), [assembler])

  const load = useCallback(() => {
    if (!asm) return
    machine.load(asm)
    setLoaded(source)
    setCheck(null)
    redraw()
  }, [machine, asm, source])

  // Switching exercises: stop, clear the machine, and load the new program as
  // soon as it is assembled (which takes a moment with ca65).
  const [loadWhenReady, setLoadWhenReady] = useState(true)
  useEffect(() => {
    setRunning(false)
    setSpeed(ex.defaultSpeed ?? DEFAULT_SPEED)
    machine.load(assembleProgram(''))
    setLoaded(null)
    setCheck(null)
    setLoadWhenReady(true)
    redraw()
  }, [ex.id, ex.defaultSpeed, machine])
  useEffect(() => {
    if (loadWhenReady && asm) {
      load()
      setLoadWhenReady(false)
    }
  }, [loadWhenReady, asm, load])

  const grade = useCallback(
    (program: AsmResult) => {
      const result = checkProgram(ex, program)
      setCheck(result)
      if (result.passed) setSolved((s) => ({ ...s, [ex.id]: true }))
    },
    [ex],
  )

  const afterHalt = useCallback(() => {
    setRunning(false)
    const program = machine.loadedProgram
    if (ex.solution && program) grade(program)
  }, [ex, machine, grade])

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
    if (!asm?.ok) return false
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
    if (asm?.ok) load()
  }

  const onCheck = () => {
    if (asm) grade(asm)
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
          <span className="nav-position" title="Exercise number">
            {exIndex + 1} / {EXERCISES.length}
          </span>
          <button onClick={() => goTo(exIndex + 1)} disabled={exIndex === EXERCISES.length - 1} aria-label="Next exercise">
            →
          </button>
          <a className="nav-link" href={url('exercises')}>
            All exercises
          </a>
          <a className="nav-link" href={url('lessons')}>
            Lessons
          </a>
          <a className="nav-link" href={url('instructions')}>
            Instructions
          </a>
        </nav>
        <label className="assembler-pick">
          <span className="muted">Assembler</span>
          <select
            value={assembler}
            onChange={(e) => {
              setCa65Error(null)
              setAssembler(e.target.value as AssemblerKind)
            }}
          >
            <option value="ca65">ca65 + ld65 (cc65 V2.19)</option>
            <option value="builtin">Built-in (simplified)</option>
          </select>
        </label>
        <div className="progress">
          {Object.values(solved).filter(Boolean).length} / {EXERCISES.filter((e) => e.solution).length} solved
        </div>
      </header>

      <main>
        <div className="col col-left">
          <section className="panel task">
            <div className="lesson">{ex.lesson}</div>
            <h2>
              {ex.title} {solved[ex.id] && <span className="solved-badge">✓ solved</span>}
            </h2>
            <Description text={ex.description} />
            <Constraints ex={ex} />
            <ReadMore ex={ex} />
            {ex.solution && (
              // Keyed by exercise, so a solution opened in one exercise starts hidden in the next.
              <details className="solution" key={ex.id}>
                <summary>Show a solution</summary>
                <pre>{ex.solution}</pre>
              </details>
            )}
          </section>

          <Editor
            value={source}
            onChange={onEdit}
            currentLine={currentLine}
            handler={currentLine ? machine.inHandler : null}
            errors={shownAsm?.errors ?? []}
            symbols={chip.def.symbols}
          />

          <AsmStatus asm={asm} shown={shownAsm} assembler={assembler} isLoaded={isLoaded} ca65Error={ca65Error} />
          <div className="actions-secondary">
            <button className="link" onClick={() => onEdit(ex.starter)} disabled={source === ex.starter}>
              Start over with the starter code
            </button>
          </div>
        </div>

        <div className="col col-mid">
          <view.Screen machine={machine} goal={goal} showGoal={showGoal} tick={tick} running={running} />

          <div className="controls">
            <button className="primary" onClick={onRun} disabled={!running && !asm?.ok} title="Ctrl/Cmd + Enter">
              {running ? '❚❚ Pause' : '▶ Run'}
            </button>
            <button onClick={onStep} disabled={!asm?.ok} title="F10">
              Step
            </button>
            <button onClick={onReset} disabled={!asm?.ok}>
              Reset
            </button>
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Speed">
              {SPEEDS.map((s, i) => (
                <option key={s.label} value={i}>
                  {s.label}
                </option>
              ))}
            </select>
            {hasGoal(ex) && (
              <label className="toggle">
                <input type="checkbox" checked={showGoal} onChange={(e) => setShowGoal(e.target.checked)} /> Show goal
              </label>
            )}
            {ex.solution && (
              <button onClick={onCheck} disabled={!asm?.ok} className="push-right">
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

        <SidePanel
          sections={[
            { id: 'cpu', title: 'CPU', content: <CpuPanel machine={machine} /> },
            { id: 'zp', title: 'Zero page', note: '$00–$FF', content: <ZeroPage machine={machine} /> },
            {
              id: 'io',
              title: machine.def.name,
              note: '$' + machine.def.ioBase.toString(16).toUpperCase().padStart(4, '0'),
              content: <view.Panel machine={machine} />,
            },
          ]}
        />
      </main>
    </div>
  )
}

function AsmStatus({
  asm,
  shown,
  assembler,
  isLoaded,
  ca65Error,
}: {
  asm: AsmResult | null
  shown: AsmResult | null
  assembler: AssemblerKind
  isLoaded: boolean
  ca65Error: string | null
}) {
  const name = assembler === 'ca65' ? 'ca65' : 'built-in assembler'
  return (
    <div className={`asm-status${shown && !shown.ok ? ' has-errors' : ''}`}>
      {ca65Error && <div className="asm-warning">ca65 could not be loaded ({ca65Error}). Using the built-in assembler.</div>}
      {!shown ? (
        <span className="muted">Loading ca65…</span>
      ) : shown.ok ? (
        <span>
          ✓ Assembled with {name}: {shown.size} bytes at ${shown.entry.toString(16).toUpperCase().padStart(4, '0')}
          {!asm && <span className="muted"> · assembling…</span>}
          {asm && !isLoaded && <span className="muted"> · changed, Run or Step loads it</span>}
        </span>
      ) : (
        <ul>
          {shown.errors.map((e, i) => (
            <li key={i}>
              {e.line > 0 && <b>Line {e.line}: </b>}
              {e.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Paragraphs separated by blank lines; a paragraph of "1. …" lines is a numbered list. */
function Description({ text }: { text: string }) {
  return (
    <div className="description">
      {text.split(/\n\s*\n/).map((para, i) => {
        const lines = para.trim().split('\n')
        if (lines.every((l) => /^\d+\.\s/.test(l))) {
          return (
            <ol key={i}>
              {lines.map((l, j) => (
                <li key={j}>{inlineCode(l.replace(/^\d+\.\s+/, ''))}</li>
              ))}
            </ol>
          )
        }
        return <p key={i}>{inlineCode(para)}</p>
      })}
    </div>
  )
}

/** `Backticks` become code, with a tooltip when the code is an instruction. */
function inlineCode(text: string) {
  return text.split(/(`[^`]+`)/).map((part, j) => {
    if (!part.startsWith('`')) return part
    const snippet = part.slice(1, -1)
    const mnemonic = mnemonicOf(snippet)
    return mnemonic ? (
      <InstructionTip key={j} mnemonic={mnemonic}>
        {snippet}
      </InstructionTip>
    ) : (
      <code key={j}>{snippet}</code>
    )
  })
}

function ReadMore({ ex }: { ex: Exercise }) {
  const lesson = ex.lessonId ? findLesson(ex.lessonId) : undefined
  if (!lesson) return null
  return (
    <p className="reading">
      📖 Read more: <a href={lessonUrl(lesson.id)}>{lesson.title}</a>
    </p>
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
