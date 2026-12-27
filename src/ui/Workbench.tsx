// The editor, the chip's screen with the run controls, and the side panel: the
// part of the editor page that exercises and the playground share. The page
// around it owns the source and decides what goes above the editor and below
// the controls.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { emptyProgram, type AsmResult } from '../cc65/program'
import { assembleProgram } from '../exercises/check'
import { CHIPS, type ChipId } from '../exercises/chips'
import { CYCLES_PER_FRAME } from '../machine/chip'
import { Machine } from '../machine/machine'
import { STORAGE } from '../storage'
import { breakpointAddresses, moveBreakpoints } from './breakpoints'
import { VIEWS } from './chipViews'
import { CpuPanel } from './CpuPanel'
import { Editor } from './Editor'
import { useResizeHandle, useStoredSize } from './resize'
import { MemoryView } from './MemoryView'
import { SidePanel } from './SidePanel'
import { ZeroPage } from './ZeroPage'

type Speed = { label: string; ips: number } | { label: string; cyclesPerFrame: number }

const SPEEDS: Speed[] = [
  { label: '1 instruction / s', ips: 1 },
  { label: '4 instructions / s', ips: 4 },
  { label: '20 instructions / s', ips: 20 },
  { label: '200 instructions / s', ips: 200 },
  { label: '1 MHz (real time)', cyclesPerFrame: CYCLES_PER_FRAME },
  { label: 'Turbo', cyclesPerFrame: 2_000_000 },
]
export const DEFAULT_SPEED = 2

/** The narrowest the left column (task and editor) and the screen column can get. */
const COLUMN_MIN = { left: 360, mid: 320 }

/** Delay before re-assembling with ca65 after an edit. */
const CA65_DEBOUNCE_MS = 120

interface Props {
  chipId: ChipId
  source: string
  onEdit: (value: string) => void
  /**
   * Names the program being worked on. When it changes (another exercise, a
   * file opened), the machine stops, is cleared, and loads the new program as
   * soon as it is assembled.
   */
  programKey: string
  /** The speed to start each program at, an index into the speed list. */
  defaultSpeed?: number
  /** Above the editor. */
  top?: ReactNode
  /** Below the assembler's status line. */
  bottom?: ReactNode
  /** The exercise's goal (see ChipKind.goalOf); null or undefined without one. */
  goal?: unknown
  /** Offer the "Show goal" toggle. */
  canShowGoal?: boolean
  /** Shows a Check button that hands over the assembled program. */
  onCheck?: (program: AsmResult) => void
  /** The program stopped by itself (BRK, RTS, an error). */
  onHalt?: (program: AsmResult) => void
  /** The machine starts over: a program is loaded, or a halted one runs again. */
  onRestart?: () => void
  /** Below the run controls, e.g. the check result. */
  result?: ReactNode
}

export function Workbench({
  chipId,
  source,
  onEdit,
  programKey,
  defaultSpeed = DEFAULT_SPEED,
  top,
  bottom,
  goal = null,
  canShowGoal = false,
  onCheck,
  onHalt,
  onRestart,
  result,
}: Props) {
  const chip = CHIPS[chipId]
  const view = VIEWS[chipId]
  // A new machine only when the chip changes; programs on the same chip share it.
  const machine = useMemo(() => new Machine(chip.def), [chip])

  // --- Assembling ------------------------------------------------------------
  const [ca65, setCa65] = useState<{ source: string; chipId: string; result: AsmResult } | null>(null)
  const [ca65Error, setCa65Error] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const result = await assembleProgram(source, chip.def)
        if (cancelled) return
        setCa65({ source, chipId: chip.def.id, result })
        setCa65Error(null)
      } catch (e) {
        if (!cancelled) setCa65Error(e instanceof Error ? e.message : String(e))
      }
    }, CA65_DEBOUNCE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [source, chip])

  /** The current source, assembled; null while ca65 is still working on it. */
  const asm: AsmResult | null = ca65?.source === source && ca65.chipId === chip.def.id ? ca65.result : null
  /** What the editor shows: the latest result, possibly a moment old while typing. */
  const shownAsm: AsmResult | null = ca65?.result ?? null

  /** The source text currently loaded into the machine. */
  const [loaded, setLoaded] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(defaultSpeed)
  const [tick, setTick] = useState(0)
  const [showGoal, setShowGoal] = useState(true)
  /** Source lines with a breakpoint. */
  const [breakpoints, setBreakpoints] = useState<ReadonlySet<number>>(() => new Set())
  /** The run stopped at a breakpoint and the machine waits there. */
  const [atBreakpoint, setAtBreakpoint] = useState(false)
  /** The machine was just loaded or reset: nothing has run since. */
  const freshRef = useRef(true)
  const redraw = () => setTick((t) => t + 1)
  const isLoaded = loaded === source

  const onRestartRef = useRef(onRestart)
  const onHaltRef = useRef(onHalt)
  useEffect(() => {
    onRestartRef.current = onRestart
    onHaltRef.current = onHalt
  })

  const load = useCallback(() => {
    if (!asm) return
    machine.load(asm)
    setLoaded(source)
    setAtBreakpoint(false)
    freshRef.current = true
    onRestartRef.current?.()
    redraw()
  }, [machine, asm, source])

  // Another program: stop, clear the machine, and load the new program as
  // soon as it is assembled (which takes a moment with ca65).
  const [loadWhenReady, setLoadWhenReady] = useState(true)
  useEffect(() => {
    setRunning(false)
    setSpeed(defaultSpeed)
    setBreakpoints(new Set())
    machine.load(emptyProgram())
    setLoaded(null)
    onRestartRef.current?.()
    setLoadWhenReady(true)
    redraw()
  }, [programKey, defaultSpeed, machine])
  useEffect(() => {
    if (loadWhenReady && asm) {
      load()
      setLoadWhenReady(false)
    }
  }, [loadWhenReady, asm, load])

  const afterHalt = useCallback(() => {
    setRunning(false)
    const program = machine.loadedProgram
    if (program) onHaltRef.current?.(program)
  }, [machine])

  // The addresses the run loop stops at. The loop reads them on every frame,
  // so a breakpoint set or cleared while the program runs counts right away.
  const program = isLoaded ? machine.loadedProgram : null
  const breakAddrs = useMemo(
    () => breakpointAddresses(program?.addrToLine ?? new Map(), breakpoints),
    [program, breakpoints],
  )
  const breakAddrsRef = useRef(breakAddrs)
  useEffect(() => {
    breakAddrsRef.current = breakAddrs
  })

  // The run loop: executes instructions on every animation frame.
  useEffect(() => {
    if (!running) return
    const sp = SPEEDS[speed]
    let raf = 0
    let last = performance.now()
    let budget = 1 // run the first instruction right away
    // Run on from where the machine waits, past a breakpoint there; a program
    // that has not started yet stops at a breakpoint on its first instruction.
    let resume = !freshRef.current
    freshRef.current = false
    const frame = (now: number) => {
      let stop: 'halt' | 'break' | 'limit'
      if ('ips' in sp) {
        budget += ((now - last) / 1000) * sp.ips
        const n = Math.floor(budget)
        budget -= n
        stop = machine.run({ instructions: n }, breakAddrsRef.current, resume)
        if (n > 0) resume = false
      } else {
        stop = machine.run({ cycles: sp.cyclesPerFrame }, breakAddrsRef.current, resume)
        resume = false
      }
      last = now
      redraw()
      if (stop === 'halt') afterHalt()
      else if (stop === 'break') {
        setRunning(false)
        setAtBreakpoint(true)
      } else raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [running, speed, machine, afterHalt])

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
      freshRef.current = true
      onRestartRef.current?.()
    }
    setAtBreakpoint(false)
    setRunning(true)
  }

  const onStep = () => {
    if (!prepare()) return
    setRunning(false)
    setAtBreakpoint(false)
    if (machine.halted) return
    freshRef.current = false
    machine.step()
    if (machine.halted) afterHalt()
    redraw()
  }

  const onReset = () => {
    setRunning(false)
    if (asm?.ok) load()
  }

  const edit = (value: string) => {
    setBreakpoints((lines) => moveBreakpoints(lines, source, value))
    onEdit(value)
    setRunning(false)
  }

  const toggleBreakpoint = (line: number) =>
    setBreakpoints((lines) => {
      const next = new Set(lines)
      if (!next.delete(line)) next.add(line)
      return next
    })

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

  // The editor's handle sets the width of the left column; the screen column gives way.
  const mainRef = useRef<HTMLElement>(null)
  const [leftWidth, setLeftWidth] = useStoredSize(STORAGE.editorWidth)
  const widthHandle = useResizeHandle({
    axis: 'x',
    label: 'Editor width',
    measure: () => {
      const [left = 0, mid = 0] = getComputedStyle(mainRef.current!).gridTemplateColumns.split(' ').map(parseFloat)
      return { size: left, min: COLUMN_MIN.left, max: left + mid - COLUMN_MIN.mid }
    },
    onResize: setLeftWidth,
    step: 20,
  })
  const columns =
    leftWidth === null
      ? undefined
      : `minmax(${COLUMN_MIN.left}px, ${leftWidth}px) minmax(${COLUMN_MIN.mid}px, 1fr) auto`

  /** Lines with an instruction: only there does a breakpoint stop the program. */
  const codeLines = useMemo(() => new Set(shownAsm?.addrToLine.values()), [shownAsm])

  const currentLine = isLoaded &&!(machine.halted?.reason === 'rts') ? machine.currentLine : undefined

  return (
    <main ref={mainRef} style={{ gridTemplateColumns: columns }}>
      <div className="col col-left">
        {top}

        <Editor
          value={source}
          onChange={edit}
          currentLine={currentLine}
          handler={currentLine ? machine.inHandler : null}
          errors={shownAsm?.errors ?? []}
          symbols={chip.def.symbols}
          breakpoints={breakpoints}
          codeLines={codeLines}
          onToggleBreakpoint={toggleBreakpoint}
          widthHandle={widthHandle}
        />

        <AsmStatus asm={asm} shown={shownAsm} isLoaded={isLoaded} ca65Error={ca65Error} />
        {bottom}
      </div>

      <div className="col col-mid">
        <view.Screen machine={machine} goal={goal ?? null} showGoal={showGoal} tick={tick} running={running} />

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
          {canShowGoal && (
            <label className="toggle">
              <input type="checkbox" checked={showGoal} onChange={(e) => setShowGoal(e.target.checked)} /> Show goal
            </label>
          )}
          {onCheck && (
            <button onClick={() => asm && onCheck(asm)} disabled={!asm?.ok} className="push-right">
              Check
            </button>
          )}
        </div>

        {machine.halted && isLoaded && <div className="halt">{machine.halted.message}</div>}
        {atBreakpoint && !running && isLoaded && !machine.halted && (
          <div className="halt">Stopped at the breakpoint on line {currentLine}. Run goes on from here.</div>
        )}

        {result}
      </div>

      <SidePanel
        sections={[
          { id: 'cpu', title: 'CPU', content: <CpuPanel machine={machine} /> },
          { id: 'zp', title: 'Zero page', note: '$00–$FF', content: <ZeroPage machine={machine} /> },
          { id: 'mem', title: 'Memory', content: <MemoryView machine={machine} /> },
          {
            id: 'io',
            title: machine.def.name,
            note: '$' + machine.def.ioBase.toString(16).toUpperCase().padStart(4, '0'),
            content: <view.Panel machine={machine} />,
          },
        ]}
      />
    </main>
  )
}

function AsmStatus({
  asm,
  shown,
  isLoaded,
  ca65Error,
}: {
  asm: AsmResult | null
  shown: AsmResult | null
  isLoaded: boolean
  ca65Error: string | null
}) {
  return (
    <div className={`asm-status${(shown && !shown.ok) || ca65Error ? ' has-errors' : ''}`}>
      {ca65Error && <div>ca65 could not be loaded ({ca65Error}). Reload the page to try again.</div>}
      {!shown ? (
        !ca65Error && <span className="muted">Loading ca65…</span>
      ) : shown.ok ? (
        <span>
          ✓ Assembled with ca65: {shown.size} bytes at ${shown.entry.toString(16).toUpperCase().padStart(4, '0')}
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
