import { CircleCheck, CircleStop, CircleX, Copy, Eraser, Play } from 'lucide-react'
import type { RunResult } from '@/engine'
import { FilesPanel } from '@/features/shared/FilesPanel'
import { modKey } from '@/lib/platform'
import { formatTime } from '@/lib/time'
import { Terminal } from '@/ui/Terminal'
import { useToast } from '@/ui/Toast'
import { Shell } from './Shell'
import type { Program } from './useProgram'

const tabNames = { output: 'Output', shell: 'Python Shell', files: 'Files' }
export type ResultsTab = keyof typeof tabNames

const endings = {
  ok: { Icon: CircleCheck, text: 'Finished' },
  error: { Icon: CircleX, text: 'Error' },
  stopped: { Icon: CircleStop, text: 'Stopped' },
  more: { Icon: CircleCheck, text: '' },
}
export interface Ending { status: RunResult['status']; ms: number }

function EndingLabel({ status, ms }: Ending) {
  const { Icon, text } = endings[status]
  return <span className="ending" data-status={status} role="status"><Icon size={15} /><span>{text}</span><small>{formatTime(ms)}</small></span>
}

interface Props {
  tab: ResultsTab
  onTab: (tab: ResultsTab) => void
  program: Program
  shell: Program
  ending: Ending | null
  onClear: () => void
  /** The file open in the editor. */
  file: string
  onOpenFile: (path: string) => void
  onGoTo: (path: string, line: number) => void
}

export function ResultsPane({ tab, onTab, program, shell, ending, onClear, file, onOpenFile, onGoTo }: Props) {
  const toast = useToast()
  const shown = tab === 'shell' ? shell : program

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shown.lines.map((l) => (l.kind === 'image' ? '' : l.kind === 'hint' ? `\n${l.text}\n` : l.text)).join(''))
      toast({ message: 'Output copied' })
    } catch {
      toast({ message: 'The browser blocked copying. Select the text and copy it instead.' })
    }
  }

  return (
    <section className="pane pane-output" aria-label="Results">
      <header className="bar">
        <div className="tabs">
          {(Object.keys(tabNames) as ResultsTab[]).map((id) => (
            <button key={id} className="tab" aria-pressed={tab === id} data-active={tab === id || undefined} onClick={() => onTab(id)}>{tabNames[id]}</button>
          ))}
        </div>
        {tab !== 'files' && (
          <div className="bar-actions">
            {ending && tab === 'output' && <EndingLabel {...ending} />}
            <button className="icon-btn" aria-label="Copy output" title="Copy output" disabled={!shown.lines.length} onClick={copy}><Copy size={16} /></button>
            <button className="icon-btn" aria-label="Clear output" title="Clear output" disabled={!shown.lines.length || shown.running}
              onClick={tab === 'shell' ? shell.clear : onClear}><Eraser size={17} /></button>
          </div>
        )}
      </header>
      {tab === 'output' && <Output program={program} finished={!!ending} onGoTo={onGoTo} />}
      {tab === 'shell' && <Shell program={shell} blocked={program.running} />}
      {tab === 'files' && <FilesPanel active={file} onOpen={onOpenFile} />}
    </section>
  )
}

function Output({ program, finished, onGoTo }: { program: Program; finished: boolean; onGoTo: Props['onGoTo'] }) {
  const { running, lines, answer, progress } = program
  if (running && !lines.length && !answer) return <div className="terminal t-note">{progress || 'Starting…'}</div>
  return (
    <Terminal lines={lines} onInput={answer} onGoTo={onGoTo} empty={finished
      ? <p>The program finished without printing anything.</p>
      : <><Play size={22} /><p><b>Your output will appear here</b>Press Run or <kbd>{modKey}</kbd> <kbd>Enter</kbd></p></>} />
  )
}
