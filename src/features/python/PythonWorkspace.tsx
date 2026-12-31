import { useState } from 'react'
import { Download, FileCode, FolderOpen, Keyboard, PencilLine, Play, RotateCcw, Square } from 'lucide-react'
import { scriptRunner } from '@/engine'
import { EngineStatus } from '@/features/shared/EngineStatus'
import { SaveStatus } from '@/features/shared/SaveStatus'
import { openShortcuts } from '@/features/shared/Shortcuts'
import { download, pickFile } from '@/lib/files'
import { modKey } from '@/lib/platform'
import { projectFiles, useFileText } from '@/storage/projectFiles'
import { useStored } from '@/storage/useStored'
import { CodeEditor } from '@/ui/CodeEditor'
import { Menu } from '@/ui/Menu'
import { SplitPane } from '@/ui/SplitPane'
import { useToast } from '@/ui/Toast'
import { examples } from './examples'
import { FileTabs } from './FileTabs'
import { ResultsPane, type Ending, type ResultsTab } from './ResultsPane'
import { useProgram } from './useProgram'
import { useTabs } from './useTabs'

export function PythonWorkspace() {
  const tabs = useTabs()
  const { active, script } = tabs
  const code = useFileText(active) ?? ''
  const program = useProgram()
  const shell = useProgram()
  const [split, setSplit] = useStored('split', 52)
  const [ending, setEnding] = useState<Ending | null>(null)
  const [resultsTab, setResultsTab] = useState<ResultsTab>('output')
  const [mobileView, setMobileView] = useState<'code' | 'output'>('code')
  const [renaming, setRenaming] = useState(false)
  const [cursor, setCursor] = useState({ line: 1, column: 1 })
  const toast = useToast()
  const busy = program.running || shell.running

  const clearOutput = () => { program.clear(); setEnding(null) }
  const stop = () => { program.stop(); shell.stop() }
  async function run() {
    if (busy) return
    const began = performance.now()
    clearOutput()
    shell.clear()
    setResultsTab('output')
    setMobileView('output')
    const result = await program.run({ code: projectFiles.text(script) ?? '', mode: 'script', name: script })
    if (result) setEnding({ status: result.status, ms: result.ms ?? performance.now() - began })
  }
  const restart = () => {
    stop()
    scriptRunner.restart()
    shell.clear()
    toast({ message: 'Python restarted' })
  }
  const create = (name: string, text: string) => { tabs.create(name, text); setMobileView('code') }

  const runButton = busy
    ? <button className="btn btn-stop" onClick={stop}><Square size={13} fill="currentColor" />Stop</button>
    : <button className="btn btn-primary" onClick={run} title={`Run ${script} (${modKey}+Enter)`}><Play size={13} fill="currentColor" />Run</button>

  return (
    <div className="workspace" data-view={mobileView}>
      <div className="mobile-switch">
        <button aria-pressed={mobileView === 'code'} onClick={() => setMobileView('code')}>Code</button>
        <button aria-pressed={mobileView === 'output'} onClick={() => setMobileView('output')}>Results</button>
        {runButton}
      </div>
      <SplitPane
        size={split}
        onResize={setSplit}
        left={
          <section className="pane pane-code" aria-label="Code">
            <header className="bar">
              <FileTabs tabs={tabs} renaming={renaming} onRenaming={setRenaming} />
              <div className="bar-actions">
                <SaveStatus />
                <Menu label="File options" items={[
                  { label: 'Open .py file', icon: FolderOpen, onSelect: () => pickFile('.py,text/x-python', create) },
                  { label: 'Rename', icon: PencilLine, onSelect: () => setRenaming(true) },
                  { label: 'Download', icon: Download, onSelect: () => download(active.split('/').at(-1)!, code, 'text/plain') },
                  '-',
                  ...examples.map((e) => ({ label: e.label, icon: FileCode, onSelect: () => create(e.file, e.code) })),
                  '-',
                  { label: 'Restart Python', icon: RotateCcw, onSelect: restart },
                  { label: 'Keyboard shortcuts', icon: Keyboard, onSelect: openShortcuts },
                ]} />
                <span className="desktop-only">{runButton}</span>
              </div>
            </header>
            <CodeEditor key={active} fill value={code} label={`Code in ${active}`} language={active.endsWith('.py') ? 'python' : 'text'}
              keys={{ 'Mod-Enter': run, 'Ctrl-Enter': run }}
              onChange={(text) => projectFiles.write(active, text)} onCursor={(line, column) => setCursor({ line, column })} />
          </section>
        }
        right={
          <ResultsPane tab={resultsTab} onTab={setResultsTab} program={program} shell={shell} ending={ending} onClear={clearOutput}
            onOpenFile={(path) => { setRenaming(false); tabs.show(path); setMobileView('code') }} />
        }
      />
      <footer className="statusbar">
        <EngineStatus runner={scriptRunner} busy={busy} waiting={!!(program.answer || shell.answer)} progress={program.progress || shell.progress} />
        <span className="status-right">Line {cursor.line}, column {cursor.column}</span>
      </footer>
    </div>
  )
}
