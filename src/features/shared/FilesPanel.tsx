import { Fragment, useState, type DragEvent } from 'react'
import { FilePlus, FileText, Folder, FolderPlus, Upload, X } from 'lucide-react'
import { baseName, folderOf, joinPath, MAX_NAME, typedPath } from '@/lib/fileNames'
import { download, pickFiles } from '@/lib/files'
import { treeRows } from '@/lib/fileTree'
import { projectFiles, useFileList, useFolderList } from '@/storage/projectFiles'
import { useStored } from '@/storage/useStored'
import { useToast } from '@/ui/Toast'
import { BackupMenu } from './BackupMenu'
import { FileEditor } from './FileEditor'
import { FileRow, indent } from './FileRow'
import { NameInput } from './NameInput'
import { isNotebook, openNotebook } from './openNotebook'

const MAX_UPLOAD = 50 * 1024 * 1024
const DRAGGED = 'application/x-tabflux-path'

interface Props {
  /** Opens a text file. Without it, the file opens in a dialog. */
  onOpen?: (path: string) => void
  onClose?: () => void
  /** The file being edited. */
  active?: string
}

export function FilesPanel({ onOpen, onClose, active }: Props) {
  const files = useFileList()
  const folders = useFolderList()
  const toast = useToast()
  const [closed, setClosed] = useStored<string[]>('closedFolders', [], { quiet: true })
  const [adding, setAdding] = useState<{ kind: 'file' | 'folder'; folder: string } | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  /** The folder being dragged over. Empty for the top level. */
  const [over, setOver] = useState<string | null>(null)

  const taken = (path: string) => toast({ message: `There is already something called ${baseName(path)} there.` })
  const unfold = (folder: string) => setClosed((all) => all.filter((path) => path !== folder))

  const open = (path: string) => {
    if (!isNotebook(path)) return (onOpen ?? setEditing)(path)
    if (openNotebook(path)) location.hash = 'notebook'
    else toast({ message: 'Stop the running notebook before opening another.' })
  }
  const add = (typed: string) => {
    const { kind, folder } = adding!
    const path = typedPath(typed, folder)
    if (!path || !projectFiles.isFree(path)) {
      if (path) taken(path)
      return false
    }
    if (kind === 'folder') projectFiles.makeFolder(path)
    else {
      projectFiles.write(path, '')
      open(path)
    }
    return true
  }
  const move = (from: string, to: string) => {
    if (!to) return false
    const moved = projectFiles.move(from, to)
    if (!moved) taken(to)
    return moved
  }
  const remove = (path: string) => {
    const removed = projectFiles.remove(path)
    const inside = removed.length - 1
    toast({ message: `Deleted ${path}${inside ? ` and ${inside} inside it` : ''}`, undo: () => projectFiles.putBack(removed) })
  }
  const upload = async (picked: File[], folder = '') => {
    const tooBig = picked.find((f) => f.size > MAX_UPLOAD)
    const good = picked.filter((f) => f.size <= MAX_UPLOAD)
    const paths: string[] = []
    for (const file of good) {
      const data = new Uint8Array(await file.arrayBuffer())
      // A shortened name must not replace a different file.
      const path = file.name.length > MAX_NAME ? projectFiles.freeName(file.name, folder) : joinPath(folder, file.name)
      projectFiles.write(path, data)
      paths.push(path)
    }
    if (tooBig) return toast({ message: `${tooBig.name} is larger than 50 MB, so it was not added.` })
    if (good.length > 1) return toast({ message: `Added ${good.length} files` })
    if (!good.length) return
    const name = baseName(paths[0])
    toast({ message: name === good[0].name ? `Added ${name}` : `The name was too long, so it was added as ${name}` })
  }

  /** Files from the computer are uploaded, and ones dragged inside the explorer are moved. */
  const dropInto = (folder: string) => ({
    onDragOver: (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); setOver(folder) },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setOver(null)
      const from = e.dataTransfer.getData(DRAGGED)
      if (!from) return void upload([...e.dataTransfer.files], folder)
      if (from !== folder && folderOf(from) !== folder && !folder.startsWith(`${from}/`)) move(from, joinPath(folder, baseName(from)))
    },
  })
  const startAdding = (kind: 'file' | 'folder', folder = '') => { unfold(folder); setRenaming(null); setAdding({ kind, folder }) }

  const nameBox = adding && (
    <li>
      <span className="files-new" style={indent(adding.folder ? adding.folder.split('/').length : 0)}>
        {adding.kind === 'folder' ? <Folder size={16} /> : <FileText size={16} />}
        <NameInput key={`${adding.kind}:${adding.folder}`} label={adding.kind === 'folder' ? 'New folder name' : 'New file name'}
          placeholder={adding.kind === 'folder' ? 'data' : 'data.txt'} onSubmit={add} onClose={() => setAdding(null)} />
      </span>
    </li>
  )

  return (
    <div className="files" data-over={over === '' || undefined} {...dropInto('')}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null) }}>
      <div className="files-head">
        <h2>Explorer</h2>
        <button className="icon-btn" aria-label="New file" title="New file" onClick={() => startAdding('file')}><FilePlus size={16} /></button>
        <button className="icon-btn" aria-label="New folder" title="New folder" onClick={() => startAdding('folder')}><FolderPlus size={16} /></button>
        <button className="icon-btn" aria-label="Upload files" title="Upload files" onClick={() => pickFiles('', upload)}><Upload size={16} /></button>
        <BackupMenu />
        {onClose && <button className="icon-btn" aria-label="Close files" title="Close" onClick={onClose}><X size={17} /></button>}
      </div>
      <ul>
        {adding?.folder === '' && nameBox}
        {treeRows(files, folders, closed).map((row) => {
          const { path, isFolder } = row
          const isOpen = isFolder && !closed.includes(path)
          return (
            <Fragment key={path}>
              <FileRow row={row} isOpen={isOpen} isText={!isFolder && (isNotebook(path) || projectFiles.text(path) !== null)}
                active={path === active} renaming={renaming === path} dropTarget={isFolder && over === path}
                onOpen={() => (isFolder ? setClosed(isOpen ? [...closed, path] : closed.filter((p) => p !== path)) : open(path))}
                onNewFile={() => startAdding('file', path)}
                onRenaming={(on) => { setAdding(null); setRenaming(on ? path : null) }}
                onRename={(typed) => move(path, typedPath(typed, folderOf(path)))}
                onDownload={() => download(row.name, projectFiles.bytes(path)!, 'application/octet-stream')}
                onDelete={() => remove(path)}
                onDragStart={(e) => { e.dataTransfer.setData(DRAGGED, path); e.dataTransfer.effectAllowed = 'move' }}
                {...dropInto(isFolder ? path : folderOf(path))} />
              {adding && adding.folder === path && nameBox}
            </Fragment>
          )
        })}
      </ul>
      {!files.length && !folders.length && !adding && <p className="files-note">No files yet.</p>}
      <p className="files-note">Files your programs create appear here.</p>
      {editing && <FileEditor key={editing} path={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
