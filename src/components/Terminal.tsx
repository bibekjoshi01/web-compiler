import { useEffect, useRef, useState } from 'react'

export interface Line {
  kind: 'stdout' | 'stderr' | 'stdin' | 'note'
  text: string
}

interface Props {
  lines: Line[]
  /** Set while the program is waiting on input(). */
  onInput: ((text: string) => void) | null
  empty: React.ReactNode
}

export function Terminal({ lines, onInput, empty }: Props) {
  const [text, setText] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const pinned = useRef(true) // Follow new output unless the user scrolled up.

  useEffect(() => {
    if (pinned.current && box.current) box.current.scrollTop = box.current.scrollHeight
  }, [lines, onInput])
  useEffect(() => {
    setText('')
    if (onInput) input.current?.focus()
  }, [onInput])

  if (!lines.length && !onInput) return <div className="empty">{empty}</div>
  return (
    <div className="terminal" ref={box} role="log" aria-label="Program output" tabIndex={0}
      onScroll={(e) => {
        const el = e.currentTarget
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
      }}
      onClick={() => { if (!getSelection()?.toString()) input.current?.focus() }}>
      {lines.map((line, i) => <span key={i} className={`t-${line.kind}`}>{line.text}</span>)}
      {onInput && (
        <form onSubmit={(e) => { e.preventDefault(); onInput(text) }}>
          <input ref={input} value={text} onChange={(e) => setText(e.target.value)} aria-label="Program input"
            autoComplete="off" autoCapitalize="off" spellCheck={false} />
        </form>
      )}
    </div>
  )
}
