import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Folder, Play, Plus, Square } from 'lucide-react'
import jupyterIcon from '../assets/jupyter.svg'
import { EngineStatus } from '../components/EngineStatus'
import { FileName, SaveStatus } from '../components/FileName'
import { FilesPanel } from '../components/FilesPanel'
import { MenuBar } from '../components/Menu'
import { openShortcuts } from '../components/Shortcuts'
import { useToast } from '../components/Toast'
import { notebookRunner as runner } from '../engine'
import { download, pickFile } from '../lib/files'
import { modKey } from '../lib/platform'
import { useStored } from '@/storage/useStored'
import { CellView, type CellActions, type CellResult } from './CellView'
import { mergeStream } from '../lib/transcript'
import { newCell, parseNotebook, serializeNotebook, type Cell, type Notebook } from './ipynb'
import { exampleNotebook, starterNotebook } from './starter'

const highestCount = (book: Notebook) => Math.max(0, ...book.cells.map((c) => c.count ?? 0))
type NewType = 'code' | 'markdown'

function AddCell({ onAdd, end }: { onAdd: (type: NewType) => void; end?: boolean }) {
  return (
    <div className="add-cell" data-end={end || undefined}>
      <button onClick={() => onAdd('code')}><Plus size={14} />Code</button>
      <button onClick={() => onAdd('markdown')}><Plus size={14} />Text</button>
    </div>
  )
}

export function NotebookWorkspace() {
  const [first] = useState(starterNotebook)
  const [book, setBook] = useStored<Notebook>('notebook', first)
  const [selected, setSelected] = useState<string | null>(book.cells[0]?.id ?? null)
  const [editing, setEditing] = useState<string | null>(null) // The text cell open for editing.
  const [renaming, setRenaming] = useState(false)
  const [queue, setQueue] = useState<string[]>([]) // The first entry is the running cell.
  const [results, setResults] = useState<Record<string, CellResult>>({})
  const [question, setQuestion] = useState<{ answer: (text: string | null) => void } | null>(null)
  const [progress, setProgress] = useState('')
  const [showFiles, setShowFiles] = useState(false)
  const [deleted, setDeleted] = useState<{ cell: Cell; index: number }[]>([])
  const abort = useRef<AbortController | null>(null)
  const counter = useRef(highestCount(book))
  const restarts = useRef(0)
  const lastKey = useRef({ key: '', time: 0 })
  const list = useRef<HTMLDivElement>(null)
  const toast = useToast()
  const running = queue.length > 0

  const setCells = (change: (cells: Cell[]) => Cell[]) => setBook((b) => ({ ...b, cells: change(b.cells) }))
  const patch = (id: string, change: (cell: Cell) => Partial<Cell>) =>
    setCells((cells) => cells.map((c) => (c.id === id ? { ...c, ...change(c) } : c)))

  /** `type`: put the cursor in the editor. Otherwise select the cell, so single-key shortcuts work. */
  const focusCell = (id: string, mode: 'type' | 'select') =>
    requestAnimationFrame(() => {
      const el = list.current?.querySelector<HTMLElement>(`[data-cell="${CSS.escape(id)}"]`)
      const target = (mode === 'type' && el?.querySelector<HTMLElement>('.cm-content')) || el
      target?.focus({ preventScroll: true })
      el?.scrollIntoView({ block: 'nearest' })
    })
  const select = (id: string) => {
    setSelected(id)
    setEditing((open) => (open === id ? open : null))
  }
  const insert = (index: number, type: NewType, mode: 'type' | 'select' = 'type') => {
    const cell = newCell(type)
    setCells((cells) => cells.toSpliced(index, 0, cell))
    setSelected(cell.id)
    setEditing(type === 'markdown' && mode === 'type' ? cell.id : null)
    focusCell(cell.id, mode)
  }

  async function runCells(cells: Cell[]) {
    if (abort.current || !cells.length) return
    const controller = (abort.current = new AbortController())
    const session = restarts.current
    setQueue(cells.map((c) => c.id))
    try {
      for (const cell of cells) {
        const began = performance.now()
        let started = false
        // Keep the old output until the new run actually produces something.
        const start = () => {
          if (started) return
          started = true
          patch(cell.id, () => ({ outputs: [] }))
        }
        const result = await runner.run({
          code: cell.source,
          mode: 'cell',
          signal: controller.signal,
          name: '',
          count: counter.current + 1,
          onClear: () => patch(cell.id, () => ({ outputs: [] })),
          onProgress: setProgress,
          onOutput: (out) => {
            start()
            patch(cell.id, (c) => {
              const prev = c.outputs.at(-1)
              // Join consecutive prints, as Jupyter does.
              if (out.output_type === 'stream' && prev?.output_type === 'stream' && prev.name === out.name)
                return { outputs: [...c.outputs.slice(0, -1), { ...prev, text: mergeStream(prev.text, out.text) }] }
              if (out.output_type === 'stream') out = { ...out, text: mergeStream('', out.text) }
              return { outputs: [...c.outputs, out] }
            })
          },
          requestInput: () =>
            new Promise((resolve, reject) => {
              controller.signal.addEventListener('abort', () => { setQuestion(null); reject(controller.signal.reason) }, { once: true })
              setQuestion({ answer: (text) => {
                setQuestion(null)
                // Keep the answer next to its question, as Colab does.
                patch(cell.id, (c) => {
                  const prev = c.outputs.at(-1)
                  const typed = (text ?? '') + '\n'
                  return prev?.output_type === 'stream' && prev.name === 'stdout'
                    ? { outputs: [...c.outputs.slice(0, -1), { ...prev, text: prev.text + typed }] }
                    : { outputs: [...c.outputs, { output_type: 'stream', name: 'stdout', text: typed }] }
                })
                resolve(text)
              } })
            }),
        })
        if (restarts.current !== session) return // Restarted while running.
        start()
        if (result.lost) {
          counter.current = 0
          setCells((all) => all.map((c) => ({ ...c, count: null })))
          setResults({ [cell.id]: { status: result.status, ms: result.ms ?? performance.now() - began,
            hint: `${result.hint ?? 'This cell did not respond to Stop, so Python was restarted.'} Variables are cleared, so run your earlier cells again.` } })
          return
        }
        const count = ++counter.current
        patch(cell.id, () => ({ count }))
        setResults((all) => ({ ...all, [cell.id]: { status: result.status, ms: result.ms ?? performance.now() - began, hint: result.hint } }))
        if (result.status !== 'ok') return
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
  const runnable = (cells: Cell[]) => cells.filter((c) => c.type === 'code' && c.source.trim())
  const runAll = () => runCells(runnable(book.cells))
  const restart = (thenRun: boolean) => {
    restarts.current++
    runner.restart()
    counter.current = 0
    setResults({})
    setCells((cells) => cells.map((c) => ({ ...c, count: null })))
    if (thenRun) runAll()
    else toast({ message: 'Session restarted. Variables are cleared.' })
  }

  const undoDelete = () => {
    const last = deleted.at(-1)
    if (!last) return
    setDeleted((all) => all.slice(0, -1))
    setCells((cells) => cells.toSpliced(last.index, 0, last.cell))
    setSelected(last.cell.id)
    focusCell(last.cell.id, 'select')
  }

  // Stable wrappers around current state, so typing in one cell does not re-render the rest.
  const impl: CellActions = {
    edit: (id, source) => patch(id, () => ({ source })),
    select,
    setEditing: (id, on) => { setEditing(on ? id : null); focusCell(id, on ? 'type' : 'select') },
    stop,
    run: (id, after) => {
      const index = book.cells.findIndex((c) => c.id === id)
      const cell = book.cells[index]
      if (!cell) return
      if (cell.type === 'code') runCells([cell])
      else setEditing(null)
      const next = book.cells[index + 1]
      if (after === 'insert' || (after === 'next' && !next)) insert(index + 1, 'code')
      else if (after === 'next') { select(next.id); focusCell(next.id, next.type === 'markdown' ? 'select' : 'type') }
      else if (cell.type !== 'code') focusCell(id, 'select')
    },
    move: (id, by) => {
      setCells((cells) => {
        const from = cells.findIndex((c) => c.id === id)
        const to = from + by
        if (from < 0 || to < 0 || to >= cells.length) return cells
        return cells.toSpliced(from, 1).toSpliced(to, 0, cells[from])
      })
      focusCell(id, 'select')
    },
    remove: (id) => {
      const index = book.cells.findIndex((c) => c.id === id)
      const cell = book.cells[index]
      if (!cell || queue.includes(id)) return
      setCells((cells) => cells.filter((c) => c.id !== id))
      setDeleted((all) => [...all, { cell, index }])
      const next = book.cells[index + 1] ?? book.cells[index - 1]
      setSelected(next?.id ?? null)
      if (next) focusCell(next.id, 'select')
      toast({ message: 'Cell deleted', undo: () => latestUndo.current() })
    },
    duplicate: (id) => {
      const index = book.cells.findIndex((c) => c.id === id)
      const copy = { ...book.cells[index], id: newCell('code').id, count: null, outputs: [] }
      setCells((cells) => cells.toSpliced(index + 1, 0, copy))
      setSelected(copy.id)
      focusCell(copy.id, 'select')
    },
    convert: (id, type) => {
      if (queue.includes(id)) return
      patch(id, (c) => (c.type === type ? {} : { type, outputs: [], count: null }))
      setEditing(null)
      focusCell(id, 'select')
    },
    clear: (id) => patch(id, () => ({ outputs: [], count: null })),
    undoDelete,
  }
  const latestUndo = useRef(undoDelete)
  latestUndo.current = undoDelete
  const latest = useRef(impl)
  latest.current = impl
  const actions = useMemo<CellActions>(() => ({
    edit: (...a) => latest.current.edit(...a),
    select: (...a) => latest.current.select(...a),
    setEditing: (...a) => latest.current.setEditing(...a),
    run: (...a) => latest.current.run(...a),
    stop: () => latest.current.stop(),
    move: (...a) => latest.current.move(...a),
    remove: (...a) => latest.current.remove(...a),
    duplicate: (...a) => latest.current.duplicate(...a),
    convert: (...a) => latest.current.convert(...a),
    clear: (...a) => latest.current.clear(...a),
    undoDelete: () => latest.current.undoDelete(),
  }), [])

  const at = book.cells.findIndex((c) => c.id === selected)
  const current = book.cells[at]
  const addAt = at < 0 ? book.cells.length : at + 1

  /** Jupyter and Colab's single-key shortcuts, active when a cell is selected but not being typed in. */
  const onKeyDown = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement
    if (e.defaultPrevented) return
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') return // Handled below.
    if (!current) return
    if (target.closest('.cm-editor')) {
      if (e.key === 'Escape') { setEditing(null); focusCell(current.id, 'select') }
      return
    }
    if (target.closest('input, [role=menu]')) return
    const onCell = target.matches('.cell')
    let handled = true
    if (e.key === 'Enter' && onCell) {
      if (e.shiftKey) impl.run(current.id, 'next')
      else if (e.metaKey || e.ctrlKey) impl.run(current.id, 'stay')
      else if (e.altKey) impl.run(current.id, 'insert')
      else if (current.type === 'markdown') impl.setEditing(current.id, true)
      else focusCell(current.id, 'type')
    } else if (e.metaKey || e.ctrlKey || e.altKey || e.repeat && e.key === 'd') {
      return
    } else {
      const go = (cell?: Cell) => { if (cell) { select(cell.id); focusCell(cell.id, 'select') } }
      const key = e.key.toLowerCase()
      const now = Date.now()
      const twice = lastKey.current.key === key && now - lastKey.current.time < 800
      lastKey.current = { key, time: now }
      if (key === 'arrowup' || key === 'k') go(book.cells[at - 1])
      else if (key === 'arrowdown' || key === 'j') go(book.cells[at + 1])
      else if (key === 'a') insert(at, 'code', 'select')
      else if (key === 'b') insert(at + 1, 'code', 'select')
      else if (key === 'm') impl.convert(current.id, 'markdown')
      else if (key === 'y') impl.convert(current.id, 'code')
      else if (key === 'z') undoDelete()
      else if (key === 'd') { if (twice) { lastKey.current.key = ''; impl.remove(current.id) } }
      else handled = false
    }
    if (handled) e.preventDefault()
  }

  // Undo delete works wherever the focus is. Editors handle the key themselves, and pass it
  // on through undoDelete once there is no typing left to undo.
  useEffect(() => {
    const onUndo = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.shiftKey || e.altKey || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
      if (!list.current?.offsetParent || (e.target as HTMLElement).closest?.('input, dialog')) return
      e.preventDefault()
      latestUndo.current()
    }
    window.addEventListener('keydown', onUndo)
    return () => window.removeEventListener('keydown', onUndo)
  }, [])

  const replaceBook = (next: Notebook, message: string) => {
    const previous = { book, results, deleted, count: counter.current }
    const show = (b: Notebook) => { setBook(b); setEditing(null); setSelected(b.cells[0]?.id ?? null) }
    show(next)
    setResults({})
    setDeleted([])
    counter.current = highestCount(next)
    toast({ message, undo: () => {
      show(previous.book)
      setResults(previous.results)
      setDeleted(previous.deleted)
      counter.current = previous.count
    } })
  }
  const open = () => pickFile('.ipynb', (name, text) => {
    try {
      replaceBook(parseNotebook(name, text), `Opened ${name}`)
    } catch (error) {
      toast({ message: (error as Error).message })
    }
  })

  const menus = [
    { label: 'File', items: [
      { label: 'New notebook', disabled: running, onSelect: () => replaceBook({ name: 'Untitled.ipynb', metadata: {}, cells: [newCell('code')] }, 'Started a new notebook') },
      { label: 'Open notebook', disabled: running, onSelect: open },
      { label: 'Open example', disabled: running, onSelect: () => replaceBook(exampleNotebook(), 'Example opened') },
      '-' as const,
      { label: 'Rename', onSelect: () => setRenaming(true) },
      { label: 'Download .ipynb', onSelect: () => download(book.name, serializeNotebook(book), 'application/x-ipynb+json') },
    ] },
    { label: 'Edit', items: [
      { label: 'Undo delete cell', shortcut: `${modKey} Z`, disabled: !deleted.length, onSelect: undoDelete },
      '-' as const,
      { label: 'Duplicate cell', disabled: !current, onSelect: () => impl.duplicate(current.id) },
      { label: 'Delete cell', shortcut: 'D D', disabled: !current || queue.includes(current.id), onSelect: () => impl.remove(current.id) },
      '-' as const,
      { label: 'Clear all outputs', disabled: running || !book.cells.some((c) => c.outputs.length), onSelect: () =>
        replaceBook({ ...book, cells: book.cells.map((c) => ({ ...c, outputs: [], count: null })) }, 'Outputs cleared') },
    ] },
    { label: 'Insert', items: [
      { label: 'Code cell above', shortcut: 'A', onSelect: () => insert(Math.max(at, 0), 'code') },
      { label: 'Code cell below', shortcut: 'B', onSelect: () => insert(addAt, 'code') },
      { label: 'Text cell below', onSelect: () => insert(addAt, 'markdown') },
    ] },
    { label: 'Runtime', items: [
      { label: 'Run all', disabled: running, onSelect: runAll },
      { label: 'Run current cell', shortcut: `${modKey} Enter`, disabled: running || current?.type !== 'code', onSelect: () => impl.run(current.id, 'stay') },
      { label: 'Run cell and all below', disabled: running || !current, onSelect: () => runCells(runnable(book.cells.slice(at))) },
      '-' as const,
      { label: 'Stop', disabled: !running, onSelect: stop },
      { label: 'Restart session', onSelect: () => { stop(); restart(false) } },
      { label: 'Restart and run all', disabled: running, onSelect: () => restart(true) },
    ] },
    { label: 'Help', items: [{ label: 'Keyboard shortcuts', onSelect: openShortcuts }] },
  ]

  return (
    <div className="workspace">
      <header className="nb-header">
        <img src={jupyterIcon} alt="" width="30" height="30" />
        <div>
          <div className="nb-title">
            <FileName name={book.name} extension=".ipynb" editing={renaming} onEditing={setRenaming} onRename={(name) => setBook((b) => ({ ...b, name }))} />
            <SaveStatus />
          </div>
          <MenuBar menus={menus} />
        </div>
      </header>
      <div className="nb-toolbar">
        <button className="btn btn-quiet" title="Add code below the selected cell" onClick={() => insert(addAt, 'code')}><Plus size={16} />Code</button>
        <button className="btn btn-quiet" title="Add text below the selected cell" onClick={() => insert(addAt, 'markdown')}><Plus size={16} />Text</button>
        <span className="rule" />
        {running ? (
          <button className="btn btn-quiet btn-quiet-stop" onClick={stop}><Square size={13} fill="currentColor" />Stop</button>
        ) : (
          <button className="btn btn-quiet" onClick={runAll}><Play size={14} fill="currentColor" />Run all</button>
        )}
        <EngineStatus runner={runner} busy={running} waiting={!!question} progress={progress} />
        <button className="btn btn-quiet" aria-pressed={showFiles} onClick={() => setShowFiles(!showFiles)}><Folder size={15} />Files</button>
      </div>
      <div className="nb-main">
      <div className="notebook" ref={list} onKeyDown={onKeyDown}>
        <div className="notebook-page">
          {book.cells.map((cell, i) => (
            <Fragment key={cell.id}>
              <AddCell onAdd={(type) => insert(i, type)} />
              <CellView cell={cell} index={i} last={i === book.cells.length - 1} selected={selected === cell.id} editing={editing === cell.id}
                state={queue[0] === cell.id ? 'running' : queue.includes(cell.id) ? 'queued' : 'idle'} result={results[cell.id]} busy={running} actions={actions} />
              {question && queue[0] === cell.id && (
                <form className="cell-input" onSubmit={(e) => { e.preventDefault(); question.answer(String(new FormData(e.currentTarget).get('answer') ?? '')) }}>
                  <input name="answer" aria-label="Program input" placeholder="Type your answer, then press Enter" autoFocus autoComplete="off" />
                </form>
              )}
            </Fragment>
          ))}
          <AddCell end onAdd={(type) => insert(book.cells.length, type)} />
        </div>
      </div>
      {showFiles && <aside className="files-side" aria-label="Files"><FilesPanel onClose={() => setShowFiles(false)} /></aside>}
      </div>
    </div>
  )
}
