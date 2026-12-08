import { url } from './paths'

export const STORAGE = {
  exercise: 'turtle6502.exercise',
  sources: 'turtle6502.sources',
  solved: 'turtle6502.solved',
  assembler: 'turtle6502.assembler',
  side: 'turtle6502.side',
}

export function loadJson<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') as T
  } catch {
    return fallback
  }
}

/** Link to the editor with an exercise loaded. */
export const exerciseUrl = (id: string) => url(`?exercise=${encodeURIComponent(id)}`)
