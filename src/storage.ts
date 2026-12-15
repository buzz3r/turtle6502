import { url } from './paths'

export const STORAGE = {
  exercise: 'turtle6502.exercise',
  sources: 'turtle6502.sources',
  solved: 'turtle6502.solved',
  side: 'turtle6502.side',
  editorHeight: 'turtle6502.editorHeight',
  editorWidth: 'turtle6502.editorWidth',
  taskCollapsed: 'turtle6502.taskCollapsed',
  playground: 'turtle6502.playground',
}

export function loadJson<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') as T
  } catch {
    return fallback
  }
}

/** Link to the editor with an exercise loaded. */
export const exerciseUrl = (id: string) => url(`editor?exercise=${encodeURIComponent(id)}`)
