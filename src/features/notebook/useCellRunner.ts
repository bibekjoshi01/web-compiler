import { useEffect, useRef, useState } from 'react'
import { notebookRunner, type Output, type RunResult } from '@/engine'
import { setNotebookRunning } from '@/features/shared/openNotebook'
import { mergeStream } from '@/lib/transcript'
import { useToast } from '@/ui/Toast'
import { highestCount, type Cell, type Notebook } from './ipynb'
import type { NotebookState } from './useNotebook'

export interface CellResult { status: RunResult['status']; ms: number; hint?: string; at?: RunResult['at'] }
interface Question { answer: (text: string | null) => void }

/** Joins consecutive prints, as Jupyter does. */
function addOutput(outputs: Output[], out: Output): Output[] {
  if (out.output_type !== 'stream') return [...outputs, out]
  const last = outputs.at(-1)
  if (last?.output_type === 'stream' && last.name === out.name)
    return [...outputs.slice(0, -1), { ...last, text: mergeStream(last.text, out.text) }]
  return [...outputs, { ...out, text: mergeStream('', out.text) }]
}

/** Runs cells one after another and records what they produce. */
export function useCellRunner({ book, setCells, patch }: Pick<NotebookState, 'book' | 'setCells' | 'patch'>) {
  const [queue, setQueue] = useState<string[]>([]) // The first entry is the running cell.
  const [results, setResults] = useState<Record<string, CellResult>>({})
  const [question, setQuestion] = useState<Question | null>(null)
  const [progress, setProgress] = useState('')
  const abort = useRef<AbortController | null>(null)
  const counter = useRef(highestCount(book))
  const restarts = useRef(0)
  const toast = useToast()

  // Closing the notebook, for example by deleting it, stops what it was running.
  useEffect(() => () => abort.current?.abort(), [])
  const running = queue.length > 0
  useEffect(() => {
    setNotebookRunning(running)
    return () => setNotebookRunning(false)
  }, [running])

  const ask = (cell: Cell, signal: AbortSignal) =>
    new Promise<string | null>((resolve, reject) => {
      signal.addEventListener('abort', () => { setQuestion(null); reject(signal.reason) }, { once: true })
      setQuestion({ answer: (text) => {
        setQuestion(null)
        // Keep the answer next to its question, as Colab does.
        patch(cell.id, (c) => ({ outputs: addOutput(c.outputs, { output_type: 'stream', name: 'stdout', text: `${text ?? ''}\n` }) }))
        resolve(text)
      } })
    })

  async function runCell(cell: Cell, signal: AbortSignal) {
    let started = false
    // Keep the old output until the new run actually produces something.
    const start = () => {
      if (started) return
      started = true
      patch(cell.id, () => ({ outputs: [] }))
    }
    const began = performance.now()
    const result = await notebookRunner.run({
      code: cell.source,
      mode: 'cell',
      count: counter.current + 1,
      signal,
      onProgress: setProgress,
      onClear: () => patch(cell.id, () => ({ outputs: [] })),
      onOutput: (out) => { start(); patch(cell.id, (c) => ({ outputs: addOutput(c.outputs, out) })) },
      requestInput: () => ask(cell, signal),
    })
    return { ...result, ms: result.ms ?? performance.now() - began, start }
  }

  const forgetCounts = () => {
    counter.current = 0
    setCells((cells) => cells.map((c) => ({ ...c, count: null })))
  }

  async function run(cells: Cell[]) {
    const runnable = cells.filter((c) => c.type === 'code')
    if (abort.current || !runnable.length) return
    const { signal } = (abort.current = new AbortController())
    const session = restarts.current
    setQueue(runnable.map((c) => c.id))
    try {
      for (const cell of runnable) {
        const { status, ms, hint, at, lost, start } = await runCell(cell, signal)
        if (restarts.current !== session) return // Restarted while running.
        start()
        if (lost) {
          forgetCounts()
          const reason = hint ?? 'This cell did not respond to Stop, so Python was restarted.'
          setResults({ [cell.id]: { status, ms, hint: `${reason} Variables are cleared, so run your earlier cells again.` } })
          return
        }
        const count = ++counter.current
        patch(cell.id, () => ({ count }))
        setResults((all) => ({ ...all, [cell.id]: { status, ms, hint, at } }))
        if (status !== 'ok') return
        setQueue((q) => q.slice(1))
      }
    } catch (error) {
      toast({ message: `Could not run the cell: ${error instanceof Error ? error.message : error}` })
    } finally {
      abort.current = null
      setQuestion(null)
      setProgress('')
      setQueue([])
    }
  }

  const stop = () => abort.current?.abort()
  /** Runs every cell from `index` on, skipping empty ones. */
  const runFrom = (index: number) => run(book.cells.slice(index).filter((c) => c.source.trim()))

  const restart = (thenRun: boolean) => {
    stop()
    restarts.current++
    notebookRunner.restart()
    setResults({})
    forgetCounts()
    if (thenRun) runFrom(0)
    else toast({ message: 'Session restarted. Variables are cleared.' })
  }

  /** Call when the whole notebook is replaced. Returns a function that undoes it. */
  const reset = (next: Notebook) => {
    const count = counter.current
    counter.current = highestCount(next)
    setResults({})
    return () => { counter.current = count; setResults(results) }
  }

  return { running, queue, results, question, progress, run, runFrom, stop, restart, reset }
}
export type CellRunner = ReturnType<typeof useCellRunner>
