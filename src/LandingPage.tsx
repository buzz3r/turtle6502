import { EXERCISES } from './exercises/exercises'
import { LESSONS } from './lessons/lessons'
import { MNEMONICS } from './emu/mnemonics'
import { url } from './paths'
import { STARTERS } from './playground'
import { exerciseUrl, loadJson, STORAGE } from './storage'
import { highlightLine } from './ui/highlight'
import { PageHeader } from './ui/PageHeader'

/** The program shown next to the introduction: the playground's Turtle Chip starter, without its comment line. */
const SAMPLE = STARTERS.turtle.replace(/^;.*\n\n?/, '').trimEnd()

/** /: what the site is, and the way to each part of it. */
export default function LandingPage() {
  const solved = loadJson<Record<string, boolean>>(STORAGE.solved, {})
  const graded = EXERCISES.filter((e) => e.solution)
  const done = graded.filter((e) => solved[e.id]).length
  const lastId = localStorage.getItem(STORAGE.exercise)
  const last = EXERCISES.find((e) => e.id === lastId)
  const start = last ?? EXERCISES[0]

  const sections = [
    {
      href: url('exercises'),
      title: 'Exercises',
      text: 'Small tasks, one idea each. Write a program, run it and check it against the goal.',
      meta: done > 0 ? `${done} / ${graded.length} solved` : `${EXERCISES.length} exercises`,
    },
    {
      href: url('lessons'),
      title: 'Lessons',
      text: 'How the 6502 works, with diagrams and small experiments to try in the page.',
      meta: `${LESSONS.length} lessons`,
    },
    {
      href: url('playground'),
      title: 'Playground',
      text: 'Your own programs on the Turtle Chip or the Pixel Chip. Open and save .s files.',
      meta: 'No goal, no checker',
    },
    {
      href: url('instructions'),
      title: 'Instructions',
      text: 'Every instruction with its address modes, opcodes and cycles, and the assembler syntax.',
      meta: `${Object.keys(MNEMONICS).length} instructions`,
    },
  ]

  return (
    <div className="app">
      <PageHeader active="/" />

      <main className="landing">
        <section className="landing-hero">
          <div className="landing-intro">
            <h1>
              Learn 6502 assembly <span>by drawing.</span>
            </h1>
            <p>
              Your programs run on an emulated 6502 and steer a turtle through a memory-mapped chip, so every{' '}
              <code>STA</code> has a visible effect. Step through the code line by line and watch the registers, the
              flags and memory change. Later, the Pixel Chip adds a screen with sprites for small games.
            </p>
            <div className="landing-actions">
              <a className="button primary" href={exerciseUrl(start.id)}>
                {last ? `Continue: ${last.title}` : 'Start the first exercise'} →
              </a>
              <a className="button" href={url('playground')}>
                Open the playground
              </a>
            </div>
          </div>
          <pre className="landing-code" aria-label="An example program: draws a square">
            {SAMPLE.split('\n').map((line, i) => (
              <div key={i}>{line ? highlightLine(line) : ' '}</div>
            ))}
          </pre>
        </section>

        <ul className="cards landing-cards">
          {sections.map((s) => (
            <li key={s.href}>
              <a className="card" href={s.href}>
                <div className="card-body">
                  <h2>{s.title}</h2>
                  <p>{s.text}</p>
                  <p className="card-meta">{s.meta}</p>
                </div>
              </a>
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}
