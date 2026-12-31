import { useCallback, useRef, useState } from 'react'
import { scriptRunner } from '@/engine'
import type { RunRequest, RunResult } from '@/engine'
import { append, type Line } from '@/lib/transcript'

type Answer = (text: string | null) => void

/** Runs code and keeps what it printed. Used by both the Output and Python Shell tabs. */
export function useProgram() {
  const [lines, setLines] = useState<Line[]>([])
  const [running, setRunning] = useState(false)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [progress, setProgress] = useState('')
  const abort = useRef<AbortController | null>(null)

  const write = useCallback((line: Line) => setLines((all) => append(all, line)), [])

  async function run(request: Pick<RunRequest, 'code' | 'mode' | 'name'>): Promise<RunResult | null> {
    if (abort.current) return null
    const { signal } = (abort.current = new AbortController())
    setRunning(true)
    try {
      const result = await scriptRunner.run({
        ...request,
        signal,
        onClear: () => setLines([]),
        onProgress: setProgress,
        onOutput: (out) => {
          if (out.output_type === 'stream') write({ kind: out.name, text: out.text })
          else if (out.output_type === 'error') write({ kind: 'stderr', text: out.traceback.join('\n') + '\n' })
          else if (typeof out.data['image/png'] === 'string')
            write({ kind: 'image', src: `data:image/png;base64,${out.data['image/png']}`, alt: 'Chart',
              width: (out.metadata as Record<string, { width?: number }>)['image/png']?.width })
          else write({ kind: 'stdout', text: String(out.data['text/plain'] ?? '') + '\n' })
        },
        requestInput: () =>
          new Promise((resolve, reject) => {
            signal.addEventListener('abort', () => { setAnswer(null); reject(signal.reason) }, { once: true })
            setAnswer(() => (text: string | null) => {
              setAnswer(null)
              write({ kind: 'stdin', text: (text ?? '^D') + '\n' })
              resolve(text)
            })
          }),
      })
      if (result.hint) write({ kind: 'hint', text: result.hint, at: request.mode === 'script' ? result.at : undefined })
      else if (result.lost) write({ kind: 'note', text: '\nThe program did not respond to Stop, so it was shut down.\n' })
      return result
    } finally {
      abort.current = null
      setAnswer(null)
      setRunning(false)
    }
  }

  return { lines, running, answer, progress, run, write, clear: () => setLines([]), stop: () => abort.current?.abort() }
}
export type Program = ReturnType<typeof useProgram>
