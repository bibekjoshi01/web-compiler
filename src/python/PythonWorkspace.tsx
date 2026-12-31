import { useEffect, useRef, useState } from 'react'
import { CircleCheck, CircleX, CircleStop, Copy, Download, Eraser, FileCode, FileText, FolderOpen, Keyboard, PencilLine, Play, Plus, RotateCcw, Square, X } from 'lucide-react'
import pythonIcon from '../assets/python.svg'
import { CodeEditor } from '../components/CodeEditor'
import { EngineStatus } from '../components/EngineStatus'
import { FileName, SaveStatus } from '../components/FileName'
import { FilesPanel } from '../components/FilesPanel'
import { Menu } from '../components/Menu'
import { openShortcuts } from '../components/Shortcuts'
import { SplitPane } from '../components/SplitPane'
import { Terminal } from '../components/Terminal'
import { useToast } from '../components/Toast'
import { scriptRunner } from '../engine'
import type { RunResult } from '../engine/runner'
import { download, pickFile } from '../lib/files'
import { modKey } from '../lib/platform'
import { projectFiles, useFileList, useFileText } from '@/storage/projectFiles'
import { useStored } from '@/storage/useStored'
import { formatTime } from '../lib/time'
import { examples, STARTER } from './examples'
import { Shell } from './Shell'
import { useProgram } from './useProgram'

const endings = {
  ok: { icon: CircleCheck, text: 'Finished' },
  error: { icon: CircleX, text: 'Error' },
  stopped: { icon: CircleStop, text: 'Stopped' },
  more: { icon: CircleCheck, text: '' },
}
const extensionOf = (path: string) => path.match(/\.[^./]+$/)?.[0] ?? ''
const tabNames = { output: 'Output', shell: 'Shell', files: 'Files' }

function ensureFirstFile() {
  if (projectFiles.getList().some((f) => f.path.endsWith('.py'))) return
  projectFiles.write('main.py', STARTER)
}

export function PythonWorkspace() {
  useState(ensureFirstFile)
  const files = useFileList()
  const [tabs, setTabs] = useStored('tabs', { open: ['main.py'], active: 'main.py' })
  const program = useProgram()
  const shell = useProgram()
  const [ending, setEnding] = useState<{ status: RunResult['status']; ms: number } | null>(null)
  const [tab, setTab] = useState<keyof typeof tabNames>('output')
  const [mobileView, setMobileView] = useState<'code' | 'output'>('code')
  const [renaming, setRenaming] = useState(false)
  const [cursor, setCursor] = useState({ line: 1, column: 1 })
  const tabList = useRef<HTMLDivElement>(null)
  const toast = useToast()

  // A program or another tab may have deleted an open file.
  const exists = (path: string) => files.some((f) => f.path === path)
  let open = tabs.open.filter(exists)
  if (!open.length) open = files.filter((f) => f.path.endsWith('.py')).slice(0, 1).map((f) => f.path)
  const active = open.includes(tabs.active) ? tabs.active : (open[0] ?? '')
  const code = useFileText(active) ?? ''
  const busy = program.running || shell.running

  useEffect(() => { if (!files.some((f) => f.path.endsWith('.py'))) ensureFirstFile() }, [files])
  useEffect(() => { tabList.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [active])

  const openTab = (path: string) => {
    setTabs({ open: open.includes(path) ? open : [...open, path], active: path })
    setRenaming(false)
    setMobileView('code')
  }
  const closeTab = (path: string) => {
    const at = open.indexOf(path)
    const rest = open.filter((p) => p !== path)
    setTabs({ open: rest, active: path === active ? rest[Math.min(at, rest.length - 1)] : active })
  }
  const create = (name: string, text: string) => {
    const path = projectFiles.freeName(name)
    projectFiles.write(path, text)
    openTab(path)
    return path
  }
  const newFile = () => { create('untitled.py', ''); setRenaming(true) }
  const rename = (to: string) => {
    if (to === active) return
    if (projectFiles.has(to)) return toast({ message: `There is already a file called ${to}.` })
    projectFiles.rename(active, to)
    setTabs({ open: open.map((p) => (p === active ? to : p)), active: to })
  }

  // With a data file open, Run still runs the program.
  const script = active.endsWith('.py') ? active : open.find((p) => p.endsWith('.py')) ?? 'main.py'

  async function run() {
    if (busy) return
    const began = performance.now()
    program.clear()
    shell.clear()
    setEnding(null)
    setTab('output')
    setMobileView('output')
    const result = await program.run({ code: projectFiles.text(script) ?? '', mode: 'script', name: script })
    if (result) setEnding({ status: result.status, ms: result.ms ?? performance.now() - began })
  }
  const stop = () => { program.stop(); shell.stop() }

  const view = tab === 'shell' ? shell : program
  const copyOutput = async () => {
    try {
      await navigator.clipboard.writeText(view.lines.map((l) => (l.kind === 'image' ? '' : l.text)).join(''))
      toast({ message: 'Output copied' })
    } catch {
      toast({ message: 'The browser blocked copying. Select the text and copy it instead.' })
    }
  }

  const runButton = busy ? (
    <button className="btn btn-stop" onClick={stop}><Square size={13} fill="currentColor" />Stop</button>
  ) : (
    <button className="btn btn-primary" onClick={run} title={`Run ${script} (${modKey}+Enter)`}><Play size={13} fill="currentColor" />Run</button>
  )
  const End = ending && endings[ending.status]

  return (
    <div className="workspace" data-view={mobileView}>
      <div className="mobile-switch">
        <button aria-pressed={mobileView === 'code'} onClick={() => setMobileView('code')}>Code</button>
        <button aria-pressed={mobileView === 'output'} onClick={() => setMobileView('output')}>Results</button>
        {runButton}
      </div>
      <SplitPane
        left={
          <section className="pane pane-code" aria-label="Code">
            <header className="bar">
              <div className="file-tabs" ref={tabList}>
                {open.map((path) => (
                  <div key={path} className="file-tab" data-active={path === active || undefined}>
                    {path.endsWith('.py') ? <img src={pythonIcon} alt="" width="16" height="16" /> : <FileText size={15} />}
                    {path === active
                      ? <FileName name={path} extension={extensionOf(path)} editing={renaming} onEditing={setRenaming} onRename={rename} />
                      : <button className="file-switch" onClick={() => openTab(path)}>{path}</button>}
                    {open.length > 1 && <button className="file-close" aria-label={`Close ${path}`} title="Close (the file is kept in Files)" onClick={() => closeTab(path)}><X size={13} /></button>}
                  </div>
                ))}
                <button className="icon-btn" aria-label="New file" title="New file" onClick={newFile}><Plus size={16} /></button>
              </div>
              <div className="bar-actions">
                <SaveStatus />
                <Menu label="File options" items={[
                  { label: 'Open .py file', icon: FolderOpen, onSelect: () => pickFile('.py,text/x-python', create) },
                  { label: 'Rename', icon: PencilLine, onSelect: () => setRenaming(true) },
                  { label: 'Download', icon: Download, onSelect: () => download(active.split('/').at(-1)!, code, 'text/plain') },
                  '-',
                  ...examples.map((e) => ({ label: e.label, icon: FileCode, onSelect: () => { create(e.file, e.code) } })),
                  '-',
                  { label: 'Restart Python', icon: RotateCcw, onSelect: () => { stop(); scriptRunner.restart(); shell.clear(); toast({ message: 'Python restarted' }) } },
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
          <section className="pane pane-output" aria-label="Results">
            <header className="bar">
              <div className="tabs">
                {(['output', 'shell', 'files'] as const).map((id) => (
                  <button key={id} className="tab" aria-pressed={tab === id} data-active={tab === id || undefined} onClick={() => setTab(id)}>{tabNames[id]}</button>
                ))}
              </div>
              {tab !== 'files' && (
                <div className="bar-actions">
                  {End && tab === 'output' && (
                    <span className="ending" data-status={ending.status} role="status"><End.icon size={15} />{End.text}<small>{formatTime(ending.ms)}</small></span>
                  )}
                  <button className="icon-btn" aria-label="Copy output" title="Copy output" disabled={!view.lines.length} onClick={copyOutput}><Copy size={16} /></button>
                  <button className="icon-btn" aria-label="Clear output" title="Clear output"
                    disabled={!view.lines.length || view.running} onClick={() => { view.clear(); if (tab === 'output') setEnding(null) }}><Eraser size={17} /></button>
                </div>
              )}
            </header>
            {tab === 'output' && (program.running && !program.lines.length && !program.answer
              ? <div className="terminal t-note">{program.progress || 'Starting…'}</div>
              : <Terminal lines={program.lines} onInput={program.answer} empty={ending
                ? <p>The program finished without printing anything.</p>
                : <><Play size={22} /><p><b>Your output will appear here</b>Press Run or <kbd>{modKey}</kbd> <kbd>Enter</kbd></p></>} />)}
            {tab === 'shell' && <Shell program={shell} blocked={program.running} />}
            {tab === 'files' && <FilesPanel onOpen={openTab} />}
          </section>
        }
      />
      <footer className="statusbar">
        <EngineStatus runner={scriptRunner} busy={busy} waiting={!!(program.answer || shell.answer)} progress={program.progress || shell.progress} />
        <span className="status-right">Line {cursor.line}, column {cursor.column}</span>
      </footer>
    </div>
  )
}
