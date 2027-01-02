import { useEffect, useMemo, useRef } from 'react'
import { Folder } from 'lucide-react'
import jupyterIcon from '@/assets/jupyter.svg'
import { notebookRunner } from '@/engine'
import { FilesPanel } from '@/features/shared/FilesPanel'
import { useOpenNotebook } from '@/features/shared/openNotebook'
import { baseName } from '@/lib/fileNames'
import { pickFile } from '@/lib/files'
import { projectFiles, useFileList } from '@/storage/projectFiles'
import { useStored } from '@/storage/useStored'
import { useToast } from '@/ui/Toast'
import { parseNotebook, type Notebook } from './ipynb'
import { importNotebook, newNotebook } from './library'
import { NotebookEditor } from './NotebookEditor'

export { prepareNotebooks } from './library'

/** Reads the notebook when it is opened. The editor keeps it up to date from then on. */
function readNotebook(path: string): { book?: Notebook; problem?: string } {
  const text = projectFiles.text(path)
  try {
    if (text === null) throw new Error(`${baseName(path)} is not a valid notebook file.`)
    return { book: parseNotebook(baseName(path), text) }
  } catch (error) {
    return { problem: (error as Error).message }
  }
}

export function NotebookWorkspace() {
  const { path, session } = useOpenNotebook()
  const files = useFileList()
  const exists = files.some((f) => f.path === path)
  const [showFiles, setShowFiles] = useStored('notebookFiles', false, { quiet: true })
  const toast = useToast()

  // Only when another notebook is opened: renaming the open one must not read it again.
  const { book, problem } = useMemo(() => (path && exists ? readNotebook(path) : {}) as ReturnType<typeof readNotebook>, [session, exists])

  // Each notebook gets its own Python, so variables never leak from one to another.
  const last = useRef(session)
  useEffect(() => {
    if (last.current !== session) notebookRunner.restart()
    last.current = session
  }, [session])

  const open = () => pickFile('.ipynb', (name, text) => {
    try {
      toast({ message: `Opened ${baseName(importNotebook(name, text))}` })
    } catch (error) {
      toast({ message: (error as Error).message })
    }
  })
  const create = () => { toast({ message: `Created ${baseName(newNotebook())}` }) }

  return (
    <div className="workspace nb-workspace">
      {showFiles && <aside className="files-side" aria-label="Files"><FilesPanel active={path ?? undefined} onClose={() => setShowFiles(false)} /></aside>}
      {path && book
        ? <NotebookEditor key={session} path={path} first={book} showFiles={showFiles} onShowFiles={setShowFiles} onNew={create} onOpen={open} />
        : <>
            <header className="nb-header">
              <img src={jupyterIcon} alt="" width="30" height="30" />
              <h2 className="file-name">Notebooks</h2>
            </header>
            <div className="nb-toolbar">
              <button className="btn btn-quiet" aria-pressed={showFiles} onClick={() => setShowFiles(!showFiles)}><Folder size={15} />Files</button>
            </div>
            <div className="nb-empty">
              <b>{problem ?? 'No notebook is open'}</b>
              <p>Choose one in Files, or start a new one.</p>
              <div>
                <button className="btn btn-primary" onClick={create}>New Notebook</button>
                <button className="btn btn-outline" onClick={open}>Open Notebook</button>
              </div>
            </div>
          </>}
    </div>
  )
}
