import { EXERCISES } from './exercises/exercises'
import { LESSONS, lessonUrl } from './lessons/lessons'
import { PageHeader } from './ui/PageHeader'

/** /lessons: every lesson, linking to its page. */
export default function LessonsPage() {
  return (
    <div className="app">
      <PageHeader active="/lessons" />
      <main className="exercise-list">
        <h1>Lessons</h1>
        <p className="muted intro">
          Background reading for the exercises: how the 6502 works, with diagrams and small experiments. Each lesson
          ends with exercises to practise it.
        </p>
        <ol className="cards lesson-cards">
          {LESSONS.map((lesson) => {
            const practice = EXERCISES.filter((e) => e.lessonId === lesson.id).length
            return (
              <li key={lesson.id}>
                <a className="card" href={lessonUrl(lesson.id)}>
                  <div className="card-body">
                    <div className="lesson">{lesson.topic}</div>
                    <h2>{lesson.title}</h2>
                    <p>{lesson.summary}</p>
                    {practice > 0 && (
                      <p className="card-meta">
                        {practice} exercise{practice === 1 ? '' : 's'}
                      </p>
                    )}
                  </div>
                </a>
              </li>
            )
          })}
        </ol>
      </main>
    </div>
  )
}
