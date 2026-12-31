import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { projectFiles, useFileText } from '@/storage/projectFiles'
import { beforeClose } from '@/storage/store'
import { useUnsaved } from '@/storage/useStored'
import { parseNotebook, serializeNotebook, type Notebook } from './ipynb'

const DELAY = 400 // Turning a notebook with charts into a file on every key press would be slow.

/** The notebook's content, written to its .ipynb file shortly after each change. */
export function useNotebookFile(path: string, first: Notebook) {
  const [book, setBook] = useState(first)
  const text = useFileText(path)
  /** What the file holds, and what the editor holds. */
  const file = useRef({ book: first, text })
  const latest = useRef({ book, path })
  const timer = useRef(0)

  const write = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = 0
    const now = latest.current
    if (now.book === file.current.book || !projectFiles.has(now.path)) return
    file.current = { book: now.book, text: serializeNotebook(now.book) }
    projectFiles.write(now.path, file.current.text!)
  }, [])

  useLayoutEffect(() => {
    latest.current = { book, path }
    if (book !== file.current.book) timer.current ||= window.setTimeout(write, DELAY)
  }, [book, path, write])

  // A program, or an upload with the same name, may have changed the file.
  useEffect(() => {
    const now = projectFiles.text(path) // `text` may already be out of date.
    if (now === null || now === file.current.text) return
    try {
      const next = parseNotebook(path, now)
      file.current = { book: next, text: now }
      setBook(next)
    } catch { /* Not a notebook, so keep what is on screen. */ }
  }, [path, text])

  useEffect(() => {
    beforeClose.add(write)
    return () => { beforeClose.delete(write); write() }
  }, [write])

  const waiting = useUnsaved('files', path)
  return { book, setBook, unsaved: waiting || book !== file.current.book }
}
