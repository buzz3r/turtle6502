import { useState } from 'react'
import { MNEMONIC_GROUPS, MNEMONICS } from './emu/mnemonics'
import { ENCODE, example, MODE_NAMES, MODE_SIZE, OPCODES, type Mode } from './emu/opcodes'
import { CodeBlock } from './lessons/CodeBlock'
import { PageHeader } from './ui/PageHeader'

const hex2 = (v: number) => '$' + v.toString(16).toUpperCase().padStart(2, '0')

interface ModeRow {
  mode: Mode
  syntax: string
  opcode: number
  bytes: number
  cycles: string
  /** Why the cycles can be higher. */
  extra?: string
}

/** Simple modes first, the order MODE_NAMES lists them in. */
const MODE_ORDER = Object.keys(MODE_NAMES) as Mode[]

function modeRows(mnemonic: string): ModeRow[] {
  const modes = [...(ENCODE.get(mnemonic) ?? [])].sort(([a], [b]) => MODE_ORDER.indexOf(a) - MODE_ORDER.indexOf(b))
  return modes.map(([mode, opcode]) => {
    const info = OPCODES[opcode]!
    const extra =
      mode === 'rel'
        ? '+1 if the branch is taken, +1 more if it lands in another page'
        : info.pagePenalty
          ? '+1 if the index crosses into the next page'
          : undefined
    return {
      mode,
      syntax: example(mnemonic, mode),
      opcode,
      bytes: MODE_SIZE[mode],
      cycles: extra ? `${info.cycles}+` : String(info.cycles),
      extra,
    }
  })
}

interface Entry {
  id: string
  title: string
  name: string
  does: string
  flags?: string
  modes?: ModeRow[]
  code?: string
  /** Everything the search looks at, in lower case. */
  text: string
}

const INSTRUCTION_GROUPS = MNEMONIC_GROUPS.map((g) => ({
  title: g.title,
  entries: g.mnemonics.map((mn): Entry => {
    const info = MNEMONICS[mn]
    const modes = modeRows(mn)
    const text = [mn, info.name, info.does, g.title, ...modes.map((m) => `${MODE_NAMES[m.mode]} ${m.syntax}`)]
    return { id: mn, title: mn, name: info.name, does: info.does, flags: info.flags, modes, text: text.join(' ').toLowerCase() }
  }),
}))

/** ca65 syntax besides instructions: the part the exercises and lessons use. */
export const SYNTAX: Omit<Entry, 'text'>[] = [
  {
    id: 'label',
    title: 'label:',
    name: 'Label',
    does: 'Names the address of whatever comes next. Use the name as a branch or jump target, or as the address of data.',
    code: 'loop:\n    dex\n    bne loop',
  },
  {
    id: 'local-label',
    title: '@label:',
    name: 'Local label',
    does: 'A label that only counts up to the next normal label. Every subroutine can have its own @loop without a clash.',
    code: 'square:\n    ldx #4\n@loop:\n    dex\n    bne @loop',
  },
  {
    id: 'constant',
    title: 'NAME = value',
    name: 'Constant',
    does: 'Gives a number a name. It produces no bytes. Handy for zero page variables.',
    code: 'posx = $10\n    lda posx',
  },
  {
    id: 'byte',
    title: '.byte',
    name: 'Bytes of data',
    does: 'Puts bytes into the program: numbers from 0 to 255, or text in quotes.',
    code: 'table: .byte 4, 9, $FF, "hi"',
  },
  {
    id: 'word',
    title: '.word',
    name: '16-bit data',
    does: 'Puts 16-bit values into the program, low byte first. Often used for addresses.',
    code: 'vector: .word draw_square',
  },
  {
    id: 'res',
    title: '.res',
    name: 'Reserve bytes',
    does: 'Reserves a number of bytes, filled with 0 or with an optional fill value.',
    code: 'buffer: .res 16\nlines:  .res 4, $FF',
  },
  {
    id: 'asciiz',
    title: '.asciiz',
    name: 'Text with an end mark',
    does: 'Puts text into the program, followed by a 0 byte that marks its end.',
    code: 'name: .asciiz "TURTLE"',
  },
  {
    id: 'numbers',
    title: '42  $2A  %101010',
    name: 'Numbers',
    does: "Decimal, hex with $, binary with %. A character in single quotes, like 'A', is its character code.",
    code: "    lda #42\n    lda #$2A\n    lda #%00101010\n    lda #'A'",
  },
  {
    id: 'low-high',
    title: '<value  >value',
    name: 'Low and high byte',
    does: 'The low or the high byte of a 16-bit value. Also gives a negative number as a byte: <-8 is $F8.',
    code: '    lda #<320       ; $40\n    ldx #>320       ; $01\n    .byte <-8',
  },
  {
    id: 'expressions',
    title: 'posx+1',
    name: 'Expressions',
    does: 'Calculations the assembler does while assembling: + - * / , << >> for shifts, & | ^ for bits, and parentheses.',
    code: 'posx = $10\n    sta posx+1\n    lda #(40 * 2) + 1',
  },
  {
    id: 'comment',
    title: '; comment',
    name: 'Comment',
    does: 'Everything after a semicolon is ignored by the assembler.',
    code: '    lda #1          ; pen down',
  },
]
const SYNTAX_GROUP = {
  title: 'Assembler syntax',
  entries: SYNTAX.map((e): Entry => ({ ...e, text: [e.title, e.name, e.does, e.code].join(' ').toLowerCase() })),
}

const ALL_GROUPS = [...INSTRUCTION_GROUPS, SYNTAX_GROUP]
const TOTAL = ALL_GROUPS.reduce((n, g) => n + g.entries.length, 0)

/** Every word of the query has to appear somewhere in the entry. */
function matches(entry: Entry, words: string[]) {
  return words.every((w) => entry.text.includes(w))
}

/**
 * The entries to show for a search, in groups. An entry whose name is the
 * query itself, like AND for "and", comes first in a group of its own:
 * otherwise it would drown among every entry whose text has the word "and".
 */
export function search(query: string): { title: string; entries: Entry[] }[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const q = words.join(' ')
  const isExact = (e: Entry) => words.length > 0 && (e.id.toLowerCase() === q || e.title.toLowerCase() === q)
  const exact = ALL_GROUPS.flatMap((g) => g.entries.filter(isExact))
  const rest = ALL_GROUPS.map((g) => ({
    ...g,
    entries: g.entries.filter((e) => !isExact(e) && matches(e, words)),
  })).filter((g) => g.entries.length > 0)
  return exact.length ? [{ title: 'Best match', entries: exact }, ...rest] : rest
}

/** /instructions: every 6502 instruction and the assembler's syntax, with a search. */
export default function InstructionsPage() {
  const [query, setQuery] = useState('')
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const groups = search(query)
  const shown = groups.reduce((n, g) => n + g.entries.length, 0)

  return (
    <div className="app">
      <PageHeader active="/instructions" />
      <main className="exercise-list instructions-page">
        <h1>Instructions</h1>
        <p className="muted intro">
          All 56 instructions of the 6502, with every address mode they support, and the assembler syntax around them.
          Cycles marked with + can take longer; hover them to see when.
        </p>
        <div className="ins-search">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
            placeholder="Search, e.g. LDA, carry, stack, indirect"
            aria-label="Search instructions"
            autoFocus
            spellCheck={false}
          />
          <span className="muted">{words.length ? `${shown} of ${TOTAL}` : `${TOTAL} entries`}</span>
        </div>

        {groups.length === 0 && <p className="muted">Nothing matches “{query}”.</p>}
        {groups.map((g) => (
          <section key={g.title} className="lesson-group">
            <h2 className="lesson">{g.title}</h2>
            <div className="ins-cards">
              {g.entries.map((e) => (
                <EntryCard key={e.id} entry={e} />
              ))}
            </div>
          </section>
        ))}
      </main>
    </div>
  )
}

function EntryCard({ entry: e }: { entry: Entry }) {
  return (
    <article className="ins-card" id={e.id}>
      <h3>
        <code className="ins-mn">{e.title}</code> {e.name}
      </h3>
      <p>{e.does}</p>
      {e.flags !== undefined && (
        <p className="ins-flags muted">{e.flags ? `Changes flags: ${e.flags}` : 'Changes no flags'}</p>
      )}
      {e.modes && (
        <table className="calc-table ins-modes">
          <thead>
            <tr>
              <th>Syntax</th>
              <th>Mode</th>
              <th>Opcode</th>
              <th>Bytes</th>
              <th>Cycles</th>
            </tr>
          </thead>
          <tbody>
            {e.modes.map((m) => (
              <tr key={m.mode}>
                <td>
                  <code>{m.syntax}</code>
                </td>
                <td>{MODE_NAMES[m.mode]}</td>
                <td>
                  <code>{hex2(m.opcode)}</code>
                </td>
                <td>{m.bytes}</td>
                <td title={m.extra} className={m.extra ? 'ins-extra' : undefined}>
                  {m.cycles}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {e.code && <CodeBlock>{e.code}</CodeBlock>}
    </article>
  )
}
