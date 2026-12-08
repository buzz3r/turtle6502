import { goalSegments } from './exercises/check'
import { EXERCISES, type Exercise } from './exercises/exercises'
import { PALETTE, SCREEN_H, SCREEN_W } from './machine/turtle'
import { exerciseUrl, loadJson, STORAGE } from './storage'

/** /exercises: every exercise with what it teaches, linking to the editor. */
export default function ExercisesPage() {
  const solved = loadJson<Record<string, boolean>>(STORAGE.solved, {})
  const total = EXERCISES.filter((e) => e.solution).length
  const done = EXERCISES.filter((e) => e.solution && solved[e.id]).length

  return (
    <div className="app">
      <header>
        <a className="brand" href="/">
          Turtle <span>6502</span>
        </a>
        <nav>
          <a className="nav-link" href="/">
            ← Back to the editor
          </a>
        </nav>
        <div className="progress push-right">
          {done} / {total} solved
        </div>
      </header>

      <main className="exercise-list">
        <h1>Exercises</h1>
        <p className="muted intro">
          Each exercise teaches one idea of 6502 assembly. Your program steers a turtle, and you solve the exercise by
          drawing the goal shown in the preview.
        </p>
        <ol className="cards">
          {EXERCISES.map((ex, i) => (
            <li key={ex.id}>
              <a className={`card${solved[ex.id] ? ' is-solved' : ''}`} href={exerciseUrl(ex.id)}>
                <Preview ex={ex} />
                {solved[ex.id] && (
                  <span className="card-check" title="Solved">
                    ✓
                  </span>
                )}
                <div className="card-body">
                  <div className="lesson">{ex.lesson}</div>
                  <h2>
                    <span className="muted">{i + 1}.</span> {ex.title}
                  </h2>
                  <p>{ex.learn}</p>
                </div>
              </a>
            </li>
          ))}
        </ol>
      </main>
    </div>
  )
}

/** A small drawing of the exercise's goal. */
function Preview({ ex }: { ex: Exercise }) {
  const segments = goalSegments(ex)
  return (
    <svg className="preview" viewBox={`0 0 ${SCREEN_W} ${SCREEN_H}`} aria-hidden>
      {segments.length === 0 && (
        <text x={SCREEN_W / 2} y={SCREEN_H / 2} textAnchor="middle" dominantBaseline="middle">
          free play
        </text>
      )}
      {segments.map((s, i) => (
        <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={PALETTE[s.color]} />
      ))}
    </svg>
  )
}
