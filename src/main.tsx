import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import ExercisesPage from './ExercisesPage'
import InstructionsPage from './InstructionsPage'
import LessonPage from './LessonPage'
import LessonsPage from './LessonsPage'
import { currentRoute } from './paths'
import './App.css'

/** Pick the page from the path. Every other path shows the editor. */
function route(path: string): ReactNode {
  if (path === '/exercises') return <ExercisesPage />
  if (path === '/lessons') return <LessonsPage />
  if (path === '/instructions') return <InstructionsPage />
  const lesson = path.match(/^\/lessons\/([^/]+)$/)
  if (lesson) return <LessonPage id={decodeURIComponent(lesson[1])} />
  return <App />
}

createRoot(document.getElementById('root')!).render(<StrictMode>{route(currentRoute())}</StrictMode>)
