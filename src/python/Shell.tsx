import { useEffect, useMemo, useRef, useState } from 'react'
import { Terminal } from '../components/Terminal'
import type { useProgram } from './useProgram'

type Program = ReturnType<typeof useProgram>

/** Python's >>> prompt. It can use the variables of the program that ran last. */
export function Shell({ program, blocked }: { program: Program; blocked: boolean }) {
  const { lines, running, answer, run, write } = program
  const [more, setMore] = useState(false)
  const [indent, setIndent] = useState('')
  const [history, setHistory] = useState<string[]>([])
  // Lines waiting their turn, after pasting several at once.
  const [waiting, setWaiting] = useState<string[]>([])

  const enter = async (typed: string) => {
    const line = typed.trim() ? typed : '' // Only the automatic indent: ends the block.
    write({ kind: 'prompt', text: more ? '... ' : '>>> ' })
    write({ kind: 'stdin', text: line + '\n' })
    if (line.trim()) setHistory((all) => (all.at(-1) === line ? all : [...all, line].slice(-200)))
    if (!line.trim() && !more) return
    const result = await run({ code: line, mode: 'shell' })
    const open = result?.status === 'more'
    setMore(open)
    setIndent(open ? line.match(/^\s*/)![0] + (line.trimEnd().endsWith(':') ? '    ' : '') : '')
  }
  // Read through a ref, so a re-render never replaces onInput and wipes what is being typed.
  const latest = useRef(enter)
  latest.current = enter

  useEffect(() => {
    if (!waiting.length || running) return
    const [next, ...rest] = waiting
    setWaiting(rest)
    latest.current(next)
  }, [waiting, running])

  const ready = !running && !blocked && !waiting.length
  const onInput = useMemo(
    () => (answer ?? (ready ? (text: string | null) => { if (text !== null) latest.current(text) } : null)),
    [answer, ready],
  )
  const shown = ready ? [...lines, { kind: 'prompt' as const, text: more ? '... ' : '>>> ' }] : lines

  return (
    <div className="shell" onPaste={(e) => {
      const pasted = e.clipboardData.getData('text').replace(/\r/g, '')
      if (answer || !ready || !pasted.includes('\n')) return
      e.preventDefault()
      setWaiting(pasted.split('\n'))
    }}>
      <Terminal lines={shown} onInput={onInput} history={answer ? [] : history} startWith={answer ? '' : indent} label="Python shell"
        empty={<p>{blocked ? 'The shell is available when your program finishes.' : 'Working…'}</p>} />
    </div>
  )
}
