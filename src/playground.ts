// The playground's project: one source file that runs on a chip you pick,
// kept in localStorage and saved to and opened from .s files on disk.

import { CHIPS, DEFAULT_CHIP, type ChipId } from './exercises/chips'

export interface Project {
  /** File name without the extension. */
  name: string
  chip: ChipId
  source: string
}

export const DEFAULT_NAME = 'playground'

/** What a new project starts with on each chip. */
export const STARTERS: Record<ChipId, string> = {
  turtle: `; A new Turtle Chip project.

    lda #1
    sta PEN         ; pen down
    ldx #4
side:
    lda #60
    sta FORWARD
    lda #64         ; a quarter turn
    sta TURN
    dex
    bne side
    brk
`,
  pixel: `; A new Pixel Chip project.

    lda #28
    sta SPR_X
    lda #13
    sta SPR_Y
    lda #<ship
    sta SPR_LO
    lda #>ship
    sta SPR_HI
    lda #5
    sta DRAW        ; draw 5 rows of the sprite
    brk

ship:
    .byte %00011000
    .byte %00111100
    .byte %01111110
    .byte %11111111
    .byte %00100100
`,
}

export const newProject = (chip: ChipId = DEFAULT_CHIP, name = DEFAULT_NAME): Project => ({
  name,
  chip,
  source: STARTERS[chip],
})

const isChip = (id: unknown): id is ChipId => typeof id === 'string' && id in CHIPS

/** A project read back from storage; anything missing or broken becomes a new project. */
export function parseProject(value: unknown): Project {
  if (!value || typeof value !== 'object') return newProject()
  const p = value as Partial<Project>
  const chip = isChip(p.chip) ? p.chip : DEFAULT_CHIP
  return {
    name: typeof p.name === 'string' && p.name.trim() ? p.name : DEFAULT_NAME,
    chip,
    source: typeof p.source === 'string' ? p.source : STARTERS[chip],
  }
}

/** The file extensions the Open button accepts. */
export const SOURCE_EXTENSIONS = ['.s', '.asm', '.a65', '.inc', '.txt']

/** "game.s" → "game"; keeps a name that has no extension. */
export function baseName(fileName: string): string {
  const name = fileName.replace(/^.*[\\/]/, '')
  const dot = name.lastIndexOf('.')
  return (dot > 0 ? name.slice(0, dot) : name) || DEFAULT_NAME
}

/** The name to save a project under: no characters file systems refuse, ending in .s. */
export function fileNameOf(name: string): string {
  const safe = name.trim().replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-') || DEFAULT_NAME
  return `${safe}.s`
}

/**
 * The chip a source file was written for: the one whose register and
 * constant names it uses more often. Names both chips share don't count.
 * Null if the source uses neither chip's names.
 */
export function guessChip(source: string): ChipId | null {
  // Comments can mention anything, so only code counts.
  const code = source.replace(/;.*$/gm, '')
  const words = code.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []
  const ids = Object.keys(CHIPS) as ChipId[]
  const names = Object.fromEntries(ids.map((id) => [id, new Set(Object.keys(CHIPS[id].def.symbols))])) as Record<
    ChipId,
    Set<string>
  >
  const score = Object.fromEntries(ids.map((id) => [id, 0])) as Record<ChipId, number>
  for (const word of words) {
    const owners = ids.filter((id) => names[id].has(word))
    if (owners.length === 1) score[owners[0]]++
  }
  const best = ids.reduce((a, b) => (score[b] > score[a] ? b : a))
  return score[best] > 0 && ids.every((id) => id === best || score[id] < score[best]) ? best : null
}
