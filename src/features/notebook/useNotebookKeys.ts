import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { CellActions } from './CellView'
import type { NotebookState } from './useNotebook'

const isUndo = (e: KeyboardEvent | ReactKeyboardEvent) =>
  (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z'

/** Jupyter and Colab's single-key shortcuts, active when a cell is selected but not being typed in. */
export function useNotebookKeys(notebook: NotebookState, actions: CellActions) {
  const lastKey = useRef({ key: '', time: 0 })
  const { book, at, current, listRef } = notebook

  const pressedTwice = (key: string) => {
    const now = Date.now()
    const twice = lastKey.current.key === key && now - lastKey.current.time < 800
    lastKey.current = { key: twice ? '' : key, time: now }
    return twice
  }

  // Undo delete works wherever the focus is. Editors handle the key themselves, and pass it
  // on through actions.undoDelete once there is no typing left to undo.
  useEffect(() => {
    const onUndo = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !isUndo(e)) return
      if (!listRef.current?.offsetParent || (e.target as HTMLElement).closest?.('input, dialog')) return
      e.preventDefault()
      actions.undoDelete()
    }
    window.addEventListener('keydown', onUndo)
    return () => window.removeEventListener('keydown', onUndo)
  }, [actions, listRef])

  return (e: ReactKeyboardEvent) => {
    const target = e.target as HTMLElement
    if (e.defaultPrevented || isUndo(e) || !current) return
    if (target.closest('.cm-editor')) {
      if (e.key === 'Escape') notebook.edit(current.id, false)
      return
    }
    if (target.closest('input, [role=menu]')) return

    const { id } = current
    if (e.key === 'Enter' && target.matches('.cell')) {
      e.preventDefault()
      if (e.shiftKey) actions.run(id, 'next')
      else if (e.metaKey || e.ctrlKey) actions.run(id, 'stay')
      else if (e.altKey) actions.run(id, 'insert')
      else if (current.type === 'markdown') notebook.edit(id, true)
      else notebook.focus(id, 'type')
      return
    }
    if (e.metaKey || e.ctrlKey || e.altKey || (e.repeat && e.key === 'd')) return

    const key = e.key.toLowerCase()
    const twice = pressedTwice(key)
    const shortcuts: Record<string, () => void> = {
      arrowup: () => notebook.goTo(book.cells[at - 1]),
      arrowdown: () => notebook.goTo(book.cells[at + 1]),
      k: () => notebook.goTo(book.cells[at - 1]),
      j: () => notebook.goTo(book.cells[at + 1]),
      a: () => notebook.insert(at, 'code', 'select'),
      b: () => notebook.insert(at + 1, 'code', 'select'),
      m: () => actions.convert(id, 'markdown'),
      y: () => actions.convert(id, 'code'),
      z: () => actions.undoDelete(),
      d: () => { if (twice) actions.remove(id) },
    }
    if (!Object.hasOwn(shortcuts, key)) return
    e.preventDefault()
    shortcuts[key]()
  }
}
