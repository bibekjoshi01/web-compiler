import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ArchiveRestore, FolderDown } from 'lucide-react'
import { download, pickFiles } from '@/lib/files'
import { useFileList, type Change } from '@/storage/projectFiles'
import { Dialog } from '@/ui/Dialog'
import { Menu } from '@/ui/Menu'
import { useToast } from '@/ui/Toast'
import { compareBackup, createBackup, readBackup, restoreBackup } from './backup'

const SHOWN = 6
const count = (n: number) => (n === 1 ? '1 file' : `${n} files`)
const filesIn = (changes: Change[]) => changes.filter(([, data]) => data).length

/** Downloads all files as a zip, and brings them back. */
export function BackupMenu() {
  const files = useFileList()
  const toast = useToast()
  /** A backup that has other versions of files in the project. */
  const [asking, setAsking] = useState<{ changes: Change[]; conflicts: string[] } | null>(null)

  const save = async () => {
    try {
      const day = new Date().toLocaleDateString('sv') // Local date as 2026-01-31.
      download(`tabflux-${day}.zip`, await createBackup(), 'application/zip')
      toast({ message: `Downloaded a backup of ${count(files.length)}` })
    } catch {
      toast({ message: 'The backup could not be made. Try again.' })
    }
  }
  const restore = (changes: Change[], keepBoth = false) => {
    setAsking(null)
    const undo = restoreBackup(changes, keepBoth)
    toast({ message: `Restored ${count(filesIn(changes))}`, undo })
  }
  const read = async ([file]: File[]) => {
    if (!file) return
    try {
      const { changes, conflicts } = compareBackup(await readBackup(file))
      if (!changes.length) toast({ message: 'You already have everything in this backup.' })
      else if (conflicts.length) setAsking({ changes, conflicts })
      else restore(changes)
    } catch (error) {
      toast({ message: (error as Error).message })
    }
  }

  return (
    <>
      <Menu label="Backup" items={[
        { label: 'Download Backup', icon: FolderDown, disabled: !files.length, onSelect: save },
        { label: 'Restore Backup', icon: ArchiveRestore, onSelect: () => pickFiles('.zip', read) },
      ]} />
      {/* Outside the explorer, whose styles are not meant for it. */}
      {asking && createPortal(
        <Dialog title="Replace Files?" open onClose={() => setAsking(null)}>
          <p>The backup has a different version of {asking.conflicts.length === 1 ? 'this file' : `these ${asking.conflicts.length} files`}:</p>
          <ul className="backup-files">
            {asking.conflicts.slice(0, SHOWN).map((path) => <li key={path}>{path}</li>)}
            {asking.conflicts.length > SHOWN && <li>and {asking.conflicts.length - SHOWN} more</li>}
          </ul>
          <div className="dialog-actions">
            <button className="btn btn-outline" onClick={() => restore(asking.changes, true)}>Keep Both</button>
            <button className="btn btn-primary" onClick={() => restore(asking.changes)}>Replace</button>
          </div>
        </Dialog>,
        document.body,
      )}
    </>
  )
}
