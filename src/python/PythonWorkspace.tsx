import { useRef, useState } from 'react'
import { CircleCheck, CircleX, CircleStop, Copy, Download, Eraser, FilePlus, FolderOpen, Keyboard, Lightbulb, PencilLine, Play, Square, SquareTerminal } from 'lucide-react'
import pythonIcon from '../assets/python.svg'
import { CodeEditor } from '../components/CodeEditor'
import { EngineStatus } from '../components/EngineStatus'
import { FileName, SaveStatus } from '../components/FileName'
import { Menu } from '../components/Menu'
import { openShortcuts } from '../components/Shortcuts'
import { SplitPane } from '../components/SplitPane'
import { Terminal, type Line } from '../components/Terminal'
import { useToast } from '../components/Toast'
import { isDemo, runner } from '../engine'
import { download, pickFile } from '../lib/files'
import { modKey } from '../lib/platform'
import { useStored } from '../lib/storage'
import { formatTime } from '../lib/time'

const DEMO = `import time

name = input("What is your name? ")
print(f"Hello, {name}!")
for i in range(3, 0, -1):
    time.sleep(0.6)
    print("Counting down:", i)
print(10 / 0)
`
const EXAMPLE = isDemo ? DEMO : `# Write your Python code here, then press Run.

name = input("What is your name? ")
print(f"Hello, {name}!")
`
const endings = {
  ok: { icon: CircleCheck, text: 'Finished' },
  error: { icon: CircleX, text: 'Error' },
  stopped: { icon: CircleStop, text: 'Stopped' },
}

export function PythonWorkspace() {
  const [file, setFile, saveState] = useStored('python', { name: 'main.py', code: EXAMPLE })
  const [lines, setLines] = useState<Line[]>([])
  const [running, setRunning] = useState(false)
  const [ending, setEnding] = useState<{ status: keyof typeof endings; ms: number } | null>(null)
  const [answer, setAnswer] = useState<((text: string) => void) | null>(null)
  const [tab, setTab] = useState<'output' | 'shell'>('output')
  const [mobileView, setMobileView] = useState<'code' | 'output'>('code')
  const [renaming, setRenaming] = useState(false)
  const [cursor, setCursor] = useState({ line: 1, column: 1 })
  const abort = useRef<AbortController | null>(null)
  const toast = useToast()

  const write = (kind: Line['kind'], text: string) => setLines((all) => [...all, { kind, text }])

  async function run() {
    if (abort.current) return
    const controller = (abort.current = new AbortController())
    const began = performance.now()
    setLines([])
    setEnding(null)
    setTab('output')
    setMobileView('output')
    setRunning(true)
    try {
      const result = await runner.run({
        code: file.code,
        mode: 'script',
        signal: controller.signal,
        onOutput: (out) => {
          if (out.output_type === 'stream') write(out.name, out.text)
          else if (out.output_type === 'error') write('stderr', out.traceback.join('\n') + '\n')
          else write('stdout', String(out.data['text/plain'] ?? '') + '\n')
        },
        requestInput: (prompt) =>
          new Promise((resolve, reject) => {
            if (prompt) write('stdout', prompt)
            controller.signal.addEventListener('abort', () => reject(controller.signal.reason), { once: true })
            setAnswer(() => (text: string) => {
              setAnswer(null)
              write('stdin', text + '\n')
              resolve(text)
            })
          }),
      })
      if (result.status === 'unavailable') write('note', result.message)
      else setEnding({ status: result.status, ms: performance.now() - began })
    } catch (error) {
      write('stderr', `Could not run the program: ${error instanceof Error ? error.message : error}\n`)
    } finally {
      abort.current = null
      setAnswer(null)
      setRunning(false)
    }
  }

  const replaceFile = (next: typeof file, message: string) => {
    const previous = file
    setFile(next)
    setMobileView('code')
    toast({ message, undo: () => setFile(previous) })
  }
  const copyOutput = async () => {
    try {
      await navigator.clipboard.writeText(lines.map((l) => l.text).join(''))
      toast({ message: 'Output copied' })
    } catch {
      toast({ message: 'The browser blocked copying. Select the text and copy it instead.' })
    }
  }

  const runButton = running ? (
    <button className="btn btn-stop" onClick={() => abort.current?.abort()}><Square size={13} fill="currentColor" />Stop</button>
  ) : (
    <button className="btn btn-primary" onClick={run} title={`Run (${modKey}+Enter)`}><Play size={13} fill="currentColor" />Run</button>
  )
  const End = ending && endings[ending.status]

  return (
    <div className="workspace" data-view={mobileView}>
      <div className="mobile-switch">
        <button aria-pressed={mobileView === 'code'} onClick={() => setMobileView('code')}>Code</button>
        <button aria-pressed={mobileView === 'output'} onClick={() => setMobileView('output')}>Output</button>
        {runButton}
      </div>
      <SplitPane
        left={
          <section className="pane pane-code" aria-label="Code">
            <header className="bar">
              <div className="file-tab">
                <img src={pythonIcon} alt="" width="17" height="17" />
                <FileName name={file.name} extension=".py" editing={renaming} onEditing={setRenaming} onRename={(name) => setFile((f) => ({ ...f, name }))} />
              </div>
              <SaveStatus state={saveState} />
              <div className="bar-actions">
                <Menu label="File options" items={[
                  { label: 'New file', icon: FilePlus, onSelect: () => replaceFile({ name: 'main.py', code: '' }, 'Started a new file') },
                  { label: 'Open .py file', icon: FolderOpen, onSelect: () =>
                    pickFile('.py,text/x-python', (name, code) => replaceFile({ name, code }, `Opened ${name}`)) },
                  { label: 'Load example', icon: Lightbulb, onSelect: () => replaceFile({ name: 'main.py', code: EXAMPLE }, 'Example loaded') },
                  '-',
                  { label: 'Rename', icon: PencilLine, onSelect: () => setRenaming(true) },
                  { label: 'Download', icon: Download, onSelect: () => download(file.name, file.code, 'text/x-python') },
                  '-',
                  { label: 'Keyboard shortcuts', icon: Keyboard, onSelect: openShortcuts },
                ]} />
                <span className="desktop-only">{runButton}</span>
              </div>
            </header>
            <CodeEditor fill value={file.code} label="Python code" keys={{ 'Mod-Enter': run, 'Ctrl-Enter': run }}
              onChange={(code) => setFile((f) => ({ ...f, code }))} onCursor={(line, column) => setCursor({ line, column })} />
          </section>
        }
        right={
          <section className="pane pane-output" aria-label="Results">
            <header className="bar">
              <div className="tabs">
                {(['output', 'shell'] as const).map((id) => (
                  <button key={id} className="tab" aria-pressed={tab === id} data-active={tab === id || undefined}
                    onClick={() => setTab(id)}>{id === 'output' ? 'Output' : 'Shell'}</button>
                ))}
              </div>
              <div className="bar-actions">
                {End && tab === 'output' && (
                  <span className="ending" data-status={ending.status} role="status"><End.icon size={15} />{End.text}<small>{formatTime(ending.ms)}</small></span>
                )}
                <button className="icon-btn" aria-label="Copy output" title="Copy output"
                  disabled={!lines.length || tab !== 'output'} onClick={copyOutput}><Copy size={16} /></button>
                <button className="icon-btn" aria-label="Clear output" title="Clear output"
                  disabled={!lines.length || running || tab !== 'output'} onClick={() => { setLines([]); setEnding(null) }}><Eraser size={17} /></button>
              </div>
            </header>
            {tab === 'output' ? (
              running && !lines.length ? <div className="terminal t-note">Starting…</div> :
              <Terminal lines={lines} onInput={answer} empty={<>
                <Play size={22} />
                <p><b>Your output will appear here</b>Press Run or <kbd>{modKey}</kbd> <kbd>Enter</kbd></p>
              </>} />
            ) : (
              <div className="empty"><SquareTerminal size={24} /><p><b>Shell</b>Try Python one line at a time. Available once the Python engine is connected.</p></div>
            )}
          </section>
        }
      />
      <footer className="statusbar">
        <EngineStatus busy={running} waiting={!!answer} />
        <span className="status-right">Line {cursor.line}, column {cursor.column}</span>
      </footer>
    </div>
  )
}
