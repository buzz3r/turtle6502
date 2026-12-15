import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { CHIPS, type ChipId } from './exercises/chips'
import {
  baseName,
  fileNameOf,
  guessChip,
  newProject,
  parseProject,
  SOURCE_EXTENSIONS,
  STARTERS,
  type Project,
} from './playground'
import { loadJson, STORAGE } from './storage'
import { PageHeader } from './ui/PageHeader'
import { Workbench } from './ui/Workbench'

const CHIP_IDS = Object.keys(CHIPS) as ChipId[]

const isStarter = (source: string) => Object.values(STARTERS).includes(source)

/** /playground: the editor without an exercise, for your own programs on either chip. */
export default function PlaygroundPage() {
  const [project, setProject] = useState<Project>(() => parseProject(loadJson<unknown>(STORAGE.playground, null)))
  useEffect(() => localStorage.setItem(STORAGE.playground, JSON.stringify(project)), [project])

  // Bumped when another program replaces the current one (New, Open), so the
  // machine starts over with it.
  const [opened, setOpened] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const update = (change: Partial<Project>) => setProject((p) => ({ ...p, ...change }))

  const switchChip = (chip: ChipId) => {
    if (chip === project.chip) return
    // An untouched starter turns into the other chip's starter; your own code stays.
    update({ chip, source: isStarter(project.source) ? STARTERS[chip] : project.source })
    setNotice(null)
  }

  const onNew = () => {
    if (!isStarter(project.source) && !confirm('Start a new project? Save this one first if you want to keep it.'))
      return
    setProject(newProject(project.chip))
    setOpened((n) => n + 1)
    setNotice(null)
  }

  const onSave = () => {
    const fileName = fileNameOf(project.name)
    const blob = new Blob([project.source], { type: 'text/plain' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = fileName
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    setNotice(`Saved as ${fileName} in your downloads.`)
  }

  const onOpenFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // opening the same file again still fires a change
    if (!file) return
    const source = (await file.text()).replace(/\r\n?/g, '\n')
    const chip = guessChip(source) ?? project.chip
    setProject({ name: baseName(file.name), chip, source })
    setOpened((n) => n + 1)
    setNotice(
      chip === project.chip
        ? `Opened ${file.name}.`
        : `Opened ${file.name}. It uses the ${CHIPS[chip].def.name}'s registers, so it runs on that chip.`,
    )
  }

  // Ctrl/Cmd+S saves the file, Ctrl/Cmd+O opens one.
  const shortcuts = useRef({ onSave, open: () => fileInput.current?.click() })
  useEffect(() => {
    shortcuts.current = { onSave, open: () => fileInput.current?.click() }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return
      const key = e.key.toLowerCase()
      if (key === 's') {
        e.preventDefault()
        shortcuts.current.onSave()
      } else if (key === 'o') {
        e.preventDefault()
        shortcuts.current.open()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="app">
      <PageHeader active="/playground" />

      <Workbench
        chipId={project.chip}
        source={project.source}
        onEdit={(source) => {
          update({ source })
          setNotice(null)
        }}
        programKey={`${project.chip}:${opened}`}
        top={
          <section className="panel playground-bar">
            <div className="segmented" role="radiogroup" aria-label="Chip">
              {CHIP_IDS.map((id) => (
                <button
                  key={id}
                  role="radio"
                  aria-checked={project.chip === id}
                  className={project.chip === id ? 'is-active' : ''}
                  onClick={() => switchChip(id)}
                >
                  {CHIPS[id].def.name}
                </button>
              ))}
            </div>
            <label className="file-name">
              <input
                value={project.name}
                onChange={(e) => update({ name: e.target.value })}
                onBlur={() => !project.name.trim() && update({ name: newProject().name })}
                spellCheck={false}
                aria-label="File name"
              />
              <span className="muted">.s</span>
            </label>
            <div className="file-actions push-right">
              <button onClick={onNew}>New</button>
              <button onClick={() => fileInput.current?.click()} title="Ctrl/Cmd + O">
                Open…
              </button>
              <button onClick={onSave} title="Ctrl/Cmd + S">
                Save
              </button>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept={SOURCE_EXTENSIONS.join(',')}
              onChange={onOpenFile}
              hidden
            />
          </section>
        }
        bottom={
          <div className="actions-secondary muted playground-note">
            {notice ?? 'Kept in this browser as you type. Save writes a .s file you can open again later.'}
          </div>
        }
      />
    </div>
  )
}
