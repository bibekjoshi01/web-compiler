import { useRef, useState } from 'react'
import { useStored } from '@/storage/useStored'
import { newCell, type Cell, type Notebook } from './ipynb'
import { starterNotebook } from './starter'

export type NewType = 'code' | 'markdown'
/** `type`: put the cursor in the editor. `select`: select the cell, so single-key shortcuts work. */
type FocusMode = 'type' | 'select'

/** The open notebook: its cells, the selection, and every way to edit them. Knows nothing about running. */
export function useNotebook() {
  const [first] = useState(starterNotebook)
  const [book, setBook] = useStored<Notebook>('notebook', first)
  const [selected, setSelected] = useState<string | null>(book.cells[0]?.id ?? null)
  const [editing, setEditing] = useState<string | null>(null) // The text cell open for editing.
  const [deleted, setDeleted] = useState<{ cell: Cell; index: number }[]>([])
  const listRef = useRef<HTMLDivElement>(null)

  const at = book.cells.findIndex((c) => c.id === selected)
  const indexOf = (id: string) => book.cells.findIndex((c) => c.id === id)

  const setCells = (change: (cells: Cell[]) => Cell[]) => setBook((b) => ({ ...b, cells: change(b.cells) }))
  const patch = (id: string, change: (cell: Cell) => Partial<Cell>) =>
    setCells((cells) => cells.map((c) => (c.id === id ? { ...c, ...change(c) } : c)))

  const focus = (id: string, mode: FocusMode) =>
    requestAnimationFrame(() => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-cell="${CSS.escape(id)}"]`)
      const target = (mode === 'type' && el?.querySelector<HTMLElement>('.cm-content')) || el
      target?.focus({ preventScroll: true })
      el?.scrollIntoView({ block: 'nearest' })
    })
  const select = (id: string) => {
    setSelected(id)
    setEditing((open) => (open === id ? open : null))
  }
  const goTo = (cell: Cell | undefined, mode: FocusMode = 'select') => {
    if (!cell) return
    select(cell.id)
    focus(cell.id, mode)
  }
  const edit = (id: string, open: boolean) => {
    setEditing(open ? id : null)
    focus(id, open ? 'type' : 'select')
  }

  const insert = (index: number, type: NewType, mode: FocusMode = 'type') => {
    const cell = newCell(type)
    setCells((cells) => cells.toSpliced(index, 0, cell))
    setSelected(cell.id)
    setEditing(type === 'markdown' && mode === 'type' ? cell.id : null)
    focus(cell.id, mode)
  }
  const move = (id: string, by: -1 | 1) => {
    setCells((cells) => {
      const from = cells.findIndex((c) => c.id === id)
      const to = from + by
      if (from < 0 || to < 0 || to >= cells.length) return cells
      return cells.toSpliced(from, 1).toSpliced(to, 0, cells[from])
    })
    focus(id, 'select')
  }
  const duplicate = (id: string) => {
    const index = indexOf(id)
    const copy = { ...book.cells[index], id: newCell('code').id, count: null, outputs: [] }
    setCells((cells) => cells.toSpliced(index + 1, 0, copy))
    setSelected(copy.id)
    focus(copy.id, 'select')
  }
  const convert = (id: string, type: NewType) => {
    patch(id, (c) => (c.type === type ? {} : { type, outputs: [], count: null }))
    edit(id, false)
  }
  const clear = (id: string) => patch(id, () => ({ outputs: [], count: null }))

  const remove = (id: string) => {
    const index = indexOf(id)
    const cell = book.cells[index]
    setCells((cells) => cells.filter((c) => c.id !== id))
    setDeleted((all) => [...all, { cell, index }])
    const next = book.cells[index + 1] ?? book.cells[index - 1]
    setSelected(next?.id ?? null)
    if (next) focus(next.id, 'select')
  }
  const undoDelete = () => {
    const last = deleted.at(-1)
    if (!last) return
    setDeleted((all) => all.slice(0, -1))
    setCells((cells) => cells.toSpliced(last.index, 0, last.cell))
    setSelected(last.cell.id)
    focus(last.cell.id, 'select')
  }

  /** Swaps in another notebook. Returns a function that brings the old one back. */
  const replace = (next: Notebook) => {
    const show = (b: Notebook) => { setBook(b); setEditing(null); setSelected(b.cells[0]?.id ?? null) }
    show(next)
    setDeleted([])
    return () => { show(book); setDeleted(deleted) }
  }

  return {
    book, selected, editing, listRef,
    /** Position of the selected cell, or -1. */
    at,
    current: book.cells[at] as Cell | undefined,
    /** Where "add below" puts a new cell. */
    addAt: at < 0 ? book.cells.length : at + 1,
    canUndoDelete: deleted.length > 0,
    rename: (name: string) => setBook((b) => ({ ...b, name })),
    setCells, patch, indexOf, select, goTo, focus, edit, insert, move, duplicate, convert, clear, remove, undoDelete, replace,
  }
}
export type NotebookState = ReturnType<typeof useNotebook>
