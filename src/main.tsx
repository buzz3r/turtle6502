import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import ExercisesPage from './ExercisesPage'
import './App.css'

// Two pages, chosen by path: the exercise list and the editor.
const isList = location.pathname.replace(/\/+$/, '') === '/exercises'

createRoot(document.getElementById('root')!).render(<StrictMode>{isList ? <ExercisesPage /> : <App />}</StrictMode>)
