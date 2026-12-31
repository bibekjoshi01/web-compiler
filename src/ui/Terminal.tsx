import { useEffect, useRef, useState } from 'react'
import type { Line } from '@/lib/transcript'
import { Ansi } from './Ansi'
import { Hint } from './Hint'

interface Props {
  lines: Line[]
  /** Set while a line of input is wanted. Null means end of input (Ctrl+D). */
  onInput: ((text: string | null) => void) | null
  /** Earlier lines, recalled with the arrow keys. */
  history?: string[]
  /** Keeps indentation going inside blocks. */
  startWith?: string
  empty?: React.ReactNode
  label?: string
  /** Shows a line of a file in the editor. */
  onGoTo?: (file: string, line: number) => void
}

export function Terminal({ lines, onInput, history = [], startWith = '', empty, label = 'Program output', onGoTo }: Props) {
  const [text, setText] = useState('')
  const [back, setBack] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const pinned = useRef(true) // Follow new output unless the user scrolled up.

  useEffect(() => {
    if (pinned.current && box.current) box.current.scrollTop = box.current.scrollHeight
  }, [lines, onInput])
  useEffect(() => {
    if (!onInput) return
    setText(startWith)
    setBack(0)
    if (box.current?.offsetParent) input.current?.focus({ preventScroll: true })
  }, [onInput, startWith])

  const submit = (value: string | null) => { pinned.current = true; setText(''); onInput?.(value) }
  const recall = (to: number) => {
    if (to < 0 || to > history.length) return
    setBack(to)
    setText(to ? history[history.length - to] : '')
  }

  if (!lines.length && !onInput) return <div className="empty">{empty}</div>
  return (
    <div className="terminal" ref={box} role="log" aria-label={label} tabIndex={0}
      onScroll={(e) => {
        const el = e.currentTarget
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
      }}
      onClick={() => { if (!getSelection()?.toString()) input.current?.focus({ preventScroll: true }) }}>
      {lines.map((line, i) => line.kind === 'image'
        ? <img key={i} src={line.src} alt={line.alt} width={line.width} />
        : line.kind === 'hint'
        ? <Hint key={i} text={line.text} line={line.at?.line} onGoTo={line.at && onGoTo && (() => onGoTo(line.at!.file, line.at!.line))} />
        : <span key={i} className={`t-${line.kind}`}><Ansi text={line.text} /></span>)}
      {onInput && (
        <form onSubmit={(e) => { e.preventDefault(); submit(text) }}>
          <input ref={input} value={text} onChange={(e) => setText(e.target.value)} aria-label="Program input"
            autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
            onKeyDown={(e) => {
              if (e.ctrlKey && e.key === 'd' && !text) { e.preventDefault(); submit(null) }
              else if (e.key === 'ArrowUp' && history.length) { e.preventDefault(); recall(back + 1) }
              else if (e.key === 'ArrowDown' && back) { e.preventDefault(); recall(back - 1) }
              else if (e.key === 'Tab' && !e.shiftKey && !text.trim()) { e.preventDefault(); setText(text + '    ') }
            }} />
        </form>
      )}
    </div>
  )
}
