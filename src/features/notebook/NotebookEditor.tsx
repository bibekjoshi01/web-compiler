import { Fragment, useState } from 'react'
import { Folder, Play, Plus, Square } from 'lucide-react'
import jupyterIcon from '@/assets/jupyter.svg'
import { notebookRunner } from '@/engine'
import { EngineStatus } from '@/features/shared/EngineStatus'
import { SaveWarning } from '@/features/shared/SaveWarning'
import { baseName, folderOf, joinPath } from '@/lib/fileNames'
import { useStableActions } from '@/lib/useStableActions'
import { projectFiles } from '@/storage/projectFiles'
import { FileName } from '@/ui/FileName'
import { MenuBar } from '@/ui/Menu'
import { useToast } from '@/ui/Toast'
import { UnsavedDot } from '@/ui/UnsavedDot'
import { AddCell } from './AddCell'
import { CellView, type CellActions } from './CellView'
import type { Notebook } from './ipynb'
import { notebookMenus } from './menus'
import { useCellRunner } from './useCellRunner'
import { useNotebook } from './useNotebook'
import { useNotebookKeys } from './useNotebookKeys'

interface Props {
  path: string
  /** The notebook as it is in the file when opened. */
  first: Notebook
  showFiles: boolean
  onShowFiles: (show: boolean) => void
  onNew: () => void
  onOpen: () => void
}

/** One open notebook: its title, menus, toolbar and cells. */
export function NotebookEditor({ path, first, showFiles, onShowFiles, onNew, onOpen }: Props) {
  const notebook = useNotebook(path, first)
  const runner = useCellRunner(notebook)
  const [renaming, setRenaming] = useState(false)
  const toast = useToast()
  const { book, addAt } = notebook
  const { running, queue, question } = runner

  const actions = useStableActions<CellActions>({
    edit: (id, source) => notebook.patch(id, () => ({ source })),
    select: notebook.select,
    setEditing: notebook.edit,
    stop: runner.stop,
    move: notebook.move,
    duplicate: notebook.duplicate,
    clear: notebook.clear,
    undoDelete: notebook.undoDelete,
    convert: (id, type) => { if (!queue.includes(id)) notebook.convert(id, type) },
    remove: (id) => {
      if (queue.includes(id)) return
      notebook.remove(id)
      toast({ message: 'Cell deleted', undo: () => actions.undoDelete() })
    },
    run: (id, after) => {
      const index = notebook.indexOf(id)
      const cell = book.cells[index]
      if (!cell) return
      if (cell.type === 'code') runner.run([cell])
      else notebook.edit(id, false)
      const next = book.cells[index + 1]
      if (after === 'insert' || (after === 'next' && !next)) notebook.insert(index + 1, 'code')
      else if (after === 'next') notebook.goTo(next, next.type === 'markdown' ? 'select' : 'type')
    },
  })
  const onKeyDown = useNotebookKeys(notebook, actions)

  const replace = (next: Notebook, message: string) => {
    const undoBook = notebook.replace(next)
    const undoRunner = runner.reset(next)
    toast({ message, undo: () => { undoBook(); undoRunner() } })
  }
  const menus = notebookMenus({ notebook, runner, actions, replace, rename: () => setRenaming(true), path, onNew, onOpen })
  const rename = (name: string) => {
    if (!projectFiles.move(path, joinPath(folderOf(path), name))) toast({ message: `There is already a file called ${name}.` })
  }

  return (
    <>
      <header className="nb-header">
        <img src={jupyterIcon} alt="" width="30" height="30" />
        <div>
          <div className="nb-title">
            <FileName name={baseName(path)} extension=".ipynb" editing={renaming} onEditing={setRenaming} onRename={rename} />
            <UnsavedDot on={notebook.unsaved} />
            <SaveWarning />
          </div>
          <MenuBar menus={menus} />
        </div>
        <EngineStatus runner={notebookRunner} busy={running} waiting={!!question} progress={runner.progress} />
      </header>

      <div className="nb-toolbar">
        <button className="btn btn-quiet" aria-pressed={showFiles} onClick={() => onShowFiles(!showFiles)}><Folder size={15} />Files</button>
        <span className="rule" />
        <button className="btn btn-quiet" title="Add code below the selected cell" onClick={() => notebook.insert(addAt, 'code')}><Plus size={16} />Code</button>
        <button className="btn btn-quiet" title="Add text below the selected cell" onClick={() => notebook.insert(addAt, 'markdown')}><Plus size={16} />Text</button>
        <span className="rule" />
        {running
          ? <button className="btn btn-quiet btn-quiet-stop" onClick={runner.stop}><Square size={13} fill="currentColor" />Stop</button>
          : <button className="btn btn-quiet" onClick={() => runner.runFrom(0)}><Play size={14} fill="currentColor" />Run all</button>}
      </div>

      <div className="notebook" ref={notebook.listRef} onKeyDown={onKeyDown}>
        <div className="notebook-page">
          {book.cells.map((cell, i) => (
            <Fragment key={cell.id}>
              <AddCell onAdd={(type) => notebook.insert(i, type)} />
              <CellView cell={cell} index={i} last={i === book.cells.length - 1}
                selected={notebook.selected === cell.id} editing={notebook.editing === cell.id}
                state={queue[0] === cell.id ? 'running' : queue.includes(cell.id) ? 'queued' : 'idle'}
                result={runner.results[cell.id]} busy={running} actions={actions} />
              {question && queue[0] === cell.id && (
                <form className="cell-input" onSubmit={(e) => { e.preventDefault(); question.answer(String(new FormData(e.currentTarget).get('answer') ?? '')) }}>
                  <input name="answer" aria-label="Program input" placeholder="Type your answer, then press Enter" autoFocus autoComplete="off" />
                </form>
              )}
            </Fragment>
          ))}
          <AddCell end onAdd={(type) => notebook.insert(book.cells.length, type)} />
        </div>
      </div>
    </>
  )
}
