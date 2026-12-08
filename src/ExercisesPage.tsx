import { goalSegments } from './exercises/check'
import { EXERCISES, type Exercise } from './exercises/exercises'
import { findLesson, lessonsByTopic } from './lessons/lessons'
import { PALETTE, SCREEN_H, SCREEN_W } from './machine/turtle'
import { exerciseUrl, loadJson, STORAGE } from './storage'
import { PageHeader } from './ui/PageHeader'

/** /exercises: every exercise with what it teaches, linking to the editor. */
export default function ExercisesPage() {
  const solved = loadJson<Record<string, boolean>>(STORAGE.solved, {})
  const total = EXERCISES.filter((e) => e.solution).length
  const done = EXERCISES.filter((e) => e.solution && solved[e.id]).length

  return (
    <div className="app">
      <PageHeader active="/exercises">
        <div className="progress push-right">
          {done} / {total} solved
        </div>
      </PageHeader>

      <main className="exercise-list">
        <h1>Exercises</h1>
        <p className="muted intro">
          Each exercise teaches one idea of 6502 assembly. Your program steers a turtle, and you solve the exercise by
          drawing the goal shown in the preview.
        </p>
        {exercisesByTopic().map(({ topic, exercises }) => (
          <section key={topic} className="lesson-group">
            <h2 className="lesson">{topic}</h2>
            <ol className="cards">
              {exercises.map((ex) => (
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
                      <h3>{ex.title}</h3>
                      <p>{ex.learn}</p>
                    </div>
                  </a>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </main>
    </div>
  )
}

const BASICS = 'Basics'
const FREE_PLAY = 'Free play'

/** The exercise's lesson topic; exercises without a lesson are basics, or free play if they aren't graded. */
const topicOf = (ex: Exercise) =>
  (ex.lessonId && findLesson(ex.lessonId)?.topic) || (ex.solution ? BASICS : FREE_PLAY)

/**
 * The exercises grouped by the same topics as the lessons, with basics first
 * and free play last.
 */
function exercisesByTopic() {
  const order = [BASICS, ...lessonsByTopic().map((g) => g.topic), FREE_PLAY]
  return order
    .map((topic) => ({ topic, exercises: EXERCISES.filter((ex) => topicOf(ex) === topic) }))
    .filter((g) => g.exercises.length > 0)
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
