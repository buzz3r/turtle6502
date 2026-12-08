import { EXERCISES } from './exercises/exercises'
import { lessonsByTopic, lessonUrl } from './lessons/lessons'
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
        {lessonsByTopic().map(({ topic, lessons }) => (
          <section key={topic} className="lesson-group">
            <h2 className="lesson">{topic}</h2>
            <ol className="cards lesson-cards">
              {lessons.map((lesson) => {
                const practice = EXERCISES.filter((e) => e.lessonId === lesson.id).length
                return (
                  <li key={lesson.id}>
                    <a className="card" href={lessonUrl(lesson.id)}>
                      <div className="card-body">
                        <h3>{lesson.title}</h3>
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
          </section>
        ))}
      </main>
    </div>
  )
}
