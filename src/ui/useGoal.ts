import { useEffect, useState } from 'react'
import { goalOf } from '../exercises/check'
import type { Exercise } from '../exercises/exercises'

/**
 * The exercise's goal: what its solution leaves on the chip. It takes ca65 a
 * moment to assemble the solution, so it is undefined until then (and stays
 * undefined if ca65 can't be loaded); null means the exercise has no goal.
 */
export function useGoal(ex: Exercise): unknown {
  const [goal, setGoal] = useState<{ id: string; value: unknown } | null>(null)
  useEffect(() => {
    let cancelled = false
    goalOf(ex).then(
      (value) => !cancelled && setGoal({ id: ex.id, value }),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [ex])
  return goal?.id === ex.id ? goal.value : undefined
}
