import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { AsmError } from '../cc65/program'
import { STORAGE } from '../storage'
import { highlightLine } from './highlight'
import { indentEdit } from './indent'
import { useResizeHandle, useStoredSize, type ResizeHandle } from './resize'

const LINE_H = 20
const PAD = 10
const HEIGHT = { initial: 440, min: 120, max: 2000 }

interface Props {
  value: string
  onChange: (value: string) => void
  /** 1-based line of the instruction about to run. */
  currentLine?: number
  /** Set while an interrupt handler runs: the current line is marked with it. */
  handler?: 'IRQ' | 'NMI' | null
  errors: AsmError[]
  /** The chip's registers and constants, highlighted as hardware names. */
  symbols?: Record<string, number>
  /** A handle on the right edge that changes the width; the page decides what that resizes. */
  widthHandle?: ResizeHandle
  /** 1-based lines with a breakpoint. */
  breakpoints?: ReadonlySet<number>
  /** Lines with an instruction; a breakpoint elsewhere is shown as one that never stops. */
  codeLines?: ReadonlySet<number>
  /** Double-clicking a line number sets or clears its breakpoint. */
  onToggleBreakpoint?: (line: number) => void
}

export function Editor({
  value,
  onChange,
  currentLine,
  handler,
  errors,
  symbols,
  widthHandle,
  breakpoints,
  codeLines,
  onToggleBreakpoint,
}: Props) {
  const textarea = useRef<HTMLTextAreaElement>(null)
  const [scroll, setScroll] = useState({ top: 0, left: 0 })
  const [savedHeight, setHeight] = useStoredSize(STORAGE.editorHeight)
  const height = Math.min(HEIGHT.max, Math.max(HEIGHT.min, savedHeight ?? HEIGHT.initial))
  const heightHandle = useResizeHandle({
    axis: 'y',
    label: 'Editor height',
    measure: () => ({ size: height, min: HEIGHT.min, max: HEIGHT.max }),
    onResize: setHeight,
    step: LINE_H,
  })
  const lines = value.split('\n')
  const errorByLine = new Map(errors.map((e) => [e.line, e.message]))

  // Keep the current line visible while stepping.
  useEffect(() => {
    const ta = textarea.current
    if (!ta || !currentLine) return
    const y = PAD + (currentLine - 1) * LINE_H
    if (y < ta.scrollTop || y + LINE_H > ta.scrollTop + ta.clientHeight) {
      ta.scrollTop = Math.max(0, y - ta.clientHeight / 2)
    }
  }, [currentLine])

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab') return
    e.preventDefault()
    const ta = e.currentTarget
    const edit = indentEdit(ta.value, ta.selectionStart, ta.selectionEnd, e.shiftKey)
    if (!edit) return
    ta.setRangeText(edit.text, edit.from, edit.to)
    ta.setSelectionRange(edit.selStart, edit.selEnd)
    onChange(ta.value)
  }

  const shift = { transform: `translate(${-scroll.left}px, ${-scroll.top}px)` }

  return (
    <div className="editor-wrap">
      <div className="editor" style={{ height }}>
        <div
          className={`gutter${onToggleBreakpoint ? ' can-break' : ''}`}
          title={onToggleBreakpoint ? 'Double-click a line number to set or clear a breakpoint' : undefined}
        >
          <div style={{ transform: `translateY(${-scroll.top}px)` }}>
            {lines.map((_, i) => (
              <div
                key={i}
                className={`gutter-line${errorByLine.has(i + 1) ? ' has-error' : ''}${currentLine === i + 1 ? ' is-current' : ''}${currentLine === i + 1 && handler ? ' in-handler' : ''}${breakpoints?.has(i + 1) ? ' has-break' : ''}${breakpoints?.has(i + 1) && codeLines && !codeLines.has(i + 1) ? ' no-code' : ''}`}
                title={
                  errorByLine.get(i + 1) ??
                  (breakpoints?.has(i + 1) && codeLines && !codeLines.has(i + 1)
                    ? 'No instruction on this line: the breakpoint never stops the program'
                    : undefined)
                }
                onDoubleClick={onToggleBreakpoint && (() => onToggleBreakpoint(i + 1))}
              >
                {currentLine === i + 1 ? (handler ?? '▶') : i + 1}
              </div>
            ))}
          </div>
        </div>
        <div className="code">
          <div className="code-layer" style={shift} aria-hidden>
            {[...(breakpoints ?? [])].filter((line) => !codeLines || codeLines.has(line)).map((line) => (
              <div key={`b${line}`} className="line-mark break" style={{ top: PAD + (line - 1) * LINE_H }} />
            ))}
            {errors.filter((e) => e.line > 0).map((e) => (
              <div key={`e${e.line}`} className="line-mark error" style={{ top: PAD + (e.line - 1) * LINE_H }} />
            ))}
            {currentLine && (
              <div
                className={`line-mark current${handler ? ' in-handler' : ''}`}
                style={{ top: PAD + (currentLine - 1) * LINE_H }}
              />
            )}
            <pre className="code-text">
              {lines.map((l, i) => (
                <div key={i}>{l ? highlightLine(l, symbols) : ' '}</div>
              ))}
            </pre>
          </div>
          <textarea
            ref={textarea}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            onScroll={(e) => setScroll({ top: e.currentTarget.scrollTop, left: e.currentTarget.scrollLeft })}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            wrap="off"
          />
        </div>
      </div>
      <div className="editor-resize" {...heightHandle} />
      {widthHandle && <div className="editor-resize-x" {...widthHandle} />}
    </div>
  )
}
