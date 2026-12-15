import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import ExercisesPage from './ExercisesPage'
import InstructionsPage from './InstructionsPage'
import LandingPage from './LandingPage'
import LessonPage from './LessonPage'
import LessonsPage from './LessonsPage'
import PlaygroundPage from './PlaygroundPage'
import { currentRoute } from './paths'
import './App.css'

/** Pick the page from the path. Every other path shows the landing page. */
function route(path: string): ReactNode {
  if (path === '/editor') return <App />
  // Links from before the landing page opened an exercise at the root: /?exercise=sos.
  if (path === '/' && new URLSearchParams(location.search).has('exercise')) return <App />
  if (path === '/exercises') return <ExercisesPage />
  if (path === '/lessons') return <LessonsPage />
  if (path === '/instructions') return <InstructionsPage />
  if (path === '/playground') return <PlaygroundPage />
  const lesson = path.match(/^\/lessons\/([^/]+)$/)
  if (lesson) return <LessonPage id={decodeURIComponent(lesson[1])} />
  return <LandingPage />
}

createRoot(document.getElementById('root')!).render(<StrictMode>{route(currentRoute())}</StrictMode>)
