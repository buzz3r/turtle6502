import { EXERCISES } from './exercises/exercises'
import { findLesson } from './lessons/lessons'
import { exerciseUrl, loadJson, STORAGE } from './storage'
import { PageHeader } from './ui/PageHeader'
import { url } from './paths'

/** /lessons/<id>: one lesson, followed by the exercises that practise it. */
export default function LessonPage({ id }: { id: string }) {
  const lesson = findLesson(id)
  if (!lesson) {
    return (
      <div className="app">
        <PageHeader active="/lessons" />
        <main className="lesson-page">
          <h1>Lesson not found</h1>
          <p>
            There's no lesson called “{id}”. <a href={url('lessons')}>See all lessons</a>.
          </p>
        </main>
      </div>
    )
  }

  const solved = loadJson<Record<string, boolean>>(STORAGE.solved, {})
  const practice = EXERCISES.filter((e) => e.lessonId === lesson.id)
  const { Content } = lesson

  return (
    <div className="app">
      <PageHeader active="/lessons" />
      <main className="lesson-page">
        <a className="back-link" href={url('lessons')}>
          ← All lessons
        </a>
        <div className="lesson">{lesson.topic}</div>
        <h1>{lesson.title}</h1>
        <article>
          <Content />
        </article>

        {practice.length > 0 && (
          <section className="practice">
            <h2>Practise it</h2>
            <ul>
              {practice.map((ex) => (
                <li key={ex.id}>
                  <a href={exerciseUrl(ex.id)}>{ex.title}</a>
                  {solved[ex.id] && <span className="solved-badge">✓ solved</span>}
                  <span className="muted"> · {ex.learn}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {lesson.source && <p className="source muted">{lesson.source} Text and graphics are our own.</p>}
      </main>
    </div>
  )
}
