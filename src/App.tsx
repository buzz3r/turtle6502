import { useCallback, useEffect, useRef, useState } from 'react'
import type { AsmResult } from './cc65/program'
import { checkProgram, goalShowsSomething, type CheckResult } from './exercises/check'
import { chipIdOf } from './exercises/chips'
import { EXERCISES, type Exercise } from './exercises/exercises'
import { mnemonicOf } from './emu/mnemonics'
import { InstructionTip } from './ui/InstructionTip'
import { useGoal } from './ui/useGoal'
import { Workbench } from './ui/Workbench'
import { exerciseUrl, loadJson, STORAGE } from './storage'
import { url } from './paths'
import { findLesson, lessonUrl } from './lessons/lessons'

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
  const goal = useGoal(ex)
  const [check, setCheck] = useState<CheckResult | null>(null)

  useEffect(() => {
    localStorage.setItem(STORAGE.exercise, exId)
    // Keep the address bar in step, so the current exercise can be linked.
    const url = exerciseUrl(exId)
    if (location.pathname + location.search !== url) history.replaceState(null, '', url)
  }, [exId])
  useEffect(() => localStorage.setItem(STORAGE.sources, JSON.stringify(sources)), [sources])
  useEffect(() => localStorage.setItem(STORAGE.solved, JSON.stringify(solved)), [solved])

  // The exercise being graded right now, so a result that arrives after
  // switching to another exercise is dropped.
  const gradingFor = useRef(ex.id)
  useEffect(() => {
    gradingFor.current = ex.id
  }, [ex.id])
  const grade = useCallback(
    async (program: AsmResult) => {
      const result = await checkProgram(ex, program)
      if (gradingFor.current !== ex.id) return
      setCheck(result)
      if (result.passed) setSolved((s) => ({ ...s, [ex.id]: true }))
    },
    [ex],
  )

  const onEdit = (value: string) => {
    setSources((s) => ({ ...s, [ex.id]: value }))
    setCheck(null)
  }

  const goTo = (index: number) => {
    const next = EXERCISES[Math.max(0, Math.min(EXERCISES.length - 1, index))]
    setExId(next.id)
  }

  // The exercise text can be folded away to make room; it stays that way across exercises.
  const [taskCollapsed, setTaskCollapsed] = useState(() => loadJson<unknown>(STORAGE.taskCollapsed, false) === true)
  useEffect(() => localStorage.setItem(STORAGE.taskCollapsed, JSON.stringify(taskCollapsed)), [taskCollapsed])

  return (
    <div className="app">
      <header>
        <a className="brand" href={url()}>
          Turtle <span>6502</span>
        </a>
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
          <a className="nav-link" href={url('playground')}>
            Playground
          </a>
        </nav>
        <div className="progress push-right">
          {Object.values(solved).filter(Boolean).length} / {EXERCISES.filter((e) => e.solution).length} solved
        </div>
      </header>

      <Workbench
        chipId={chipIdOf(ex)}
        source={source}
        onEdit={onEdit}
        programKey={ex.id}
        defaultSpeed={ex.defaultSpeed}
        goal={goal}
        canShowGoal={goalShowsSomething(ex, goal)}
        onCheck={ex.solution ? grade : undefined}
        onHalt={ex.solution ? grade : undefined}
        onRestart={() => setCheck(null)}
        top={
          <section className={`panel task${taskCollapsed ? ' is-collapsed' : ''}`}>
            <button
              className="side-toggle task-toggle"
              onClick={() => setTaskCollapsed((c) => !c)}
              aria-expanded={!taskCollapsed}
              aria-controls="task-body"
              aria-label={taskCollapsed ? 'Show the exercise text' : 'Hide the exercise text'}
              title={taskCollapsed ? 'Show the exercise text' : 'Hide the exercise text'}
            >
              {/* An SVG, not a rotated «: a font glyph sits off-center in its line box. */}
              <svg className={taskCollapsed ? 'down' : undefined} viewBox="0 0 10 10" aria-hidden>
                <path d="M2 5 L5 2 L8 5 M2 8 L5 5 L8 8" />
              </svg>
            </button>
            <div className="lesson">{ex.lesson}</div>
            <h2>
              {ex.title} {solved[ex.id] && <span className="solved-badge">✓ solved</span>}
            </h2>
            <div id="task-body" hidden={taskCollapsed}>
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
            </div>
          </section>
        }
        bottom={
          <div className="actions-secondary">
            <button className="link" onClick={() => onEdit(ex.starter)} disabled={source === ex.starter}>
              Start over with the starter code
            </button>
          </div>
        }
        result={
          check && (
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
          )
        }
      />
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
