import { openShortcuts } from '@/features/shared/Shortcuts'
import { download, pickFile } from '@/lib/files'
import { modKey } from '@/lib/platform'
import type { MenuEntry } from '@/ui/Menu'
import type { CellActions } from './CellView'
import { newCell, parseNotebook, serializeNotebook, type Notebook } from './ipynb'
import { exampleNotebook } from './starter'
import type { CellRunner } from './useCellRunner'
import type { NotebookState } from './useNotebook'

interface Options {
  notebook: NotebookState
  runner: CellRunner
  actions: CellActions
  replace: (next: Notebook, message: string) => void
  rename: () => void
  showError: (message: string) => void
}

const blank = (): Notebook => ({ name: 'Untitled.ipynb', metadata: {}, cells: [newCell('code')] })

export function notebookMenus({ notebook, runner, actions, replace, rename, showError }: Options): { label: string; items: MenuEntry[] }[] {
  const { book, at, addAt, current } = notebook
  const { running, queue } = runner
  const onCurrent = (act: (id: string) => void) => () => { if (current) act(current.id) }

  const open = () => pickFile('.ipynb', (name, text) => {
    try {
      replace(parseNotebook(name, text), `Opened ${name}`)
    } catch (error) {
      showError((error as Error).message)
    }
  })
  const clearOutputs = () =>
    replace({ ...book, cells: book.cells.map((c) => ({ ...c, outputs: [], count: null })) }, 'Outputs cleared')

  return [
    { label: 'File', items: [
      { label: 'New notebook', disabled: running, onSelect: () => replace(blank(), 'Started a new notebook') },
      { label: 'Open notebook', disabled: running, onSelect: open },
      { label: 'Open example', disabled: running, onSelect: () => replace(exampleNotebook(), 'Example opened') },
      '-',
      { label: 'Rename', onSelect: rename },
      { label: 'Download .ipynb', onSelect: () => download(book.name, serializeNotebook(book), 'application/x-ipynb+json') },
    ] },
    { label: 'Edit', items: [
      { label: 'Undo delete cell', shortcut: `${modKey} Z`, disabled: !notebook.canUndoDelete, onSelect: actions.undoDelete },
      '-',
      { label: 'Duplicate cell', disabled: !current, onSelect: onCurrent(actions.duplicate) },
      { label: 'Delete cell', shortcut: 'D D', disabled: !current || queue.includes(current.id), onSelect: onCurrent(actions.remove) },
      '-',
      { label: 'Clear all outputs', disabled: running || !book.cells.some((c) => c.outputs.length), onSelect: clearOutputs },
    ] },
    { label: 'Insert', items: [
      { label: 'Code cell above', shortcut: 'A', onSelect: () => notebook.insert(Math.max(at, 0), 'code') },
      { label: 'Code cell below', shortcut: 'B', onSelect: () => notebook.insert(addAt, 'code') },
      { label: 'Text cell below', onSelect: () => notebook.insert(addAt, 'markdown') },
    ] },
    { label: 'Runtime', items: [
      { label: 'Run all', disabled: running, onSelect: () => runner.runFrom(0) },
      { label: 'Run current cell', shortcut: `${modKey} Enter`, disabled: running || current?.type !== 'code', onSelect: onCurrent((id) => actions.run(id, 'stay')) },
      { label: 'Run cell and all below', disabled: running || !current, onSelect: () => runner.runFrom(at) },
      '-',
      { label: 'Stop', disabled: !running, onSelect: runner.stop },
      { label: 'Restart session', onSelect: () => runner.restart(false) },
      { label: 'Restart and run all', disabled: running, onSelect: () => runner.restart(true) },
    ] },
    { label: 'Help', items: [{ label: 'Keyboard shortcuts', onSelect: openShortcuts }] },
  ]
}
