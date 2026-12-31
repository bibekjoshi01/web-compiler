import { useState } from 'react'
import { Download, File as FileIcon, FileText, Trash2, Upload, X } from 'lucide-react'
import pythonIcon from '@/assets/python.svg'
import { download, pickFiles } from '@/lib/files'
import { projectFiles, useFileList } from '@/storage/projectFiles'
import { useToast } from '@/ui/Toast'

const MAX_UPLOAD = 50 * 1024 * 1024
const sizeText = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

interface Props {
  /** Opens a text file for editing. Without it, files can only be managed. */
  onOpen?: (path: string) => void
  onClose?: () => void
}

export function FilesPanel({ onOpen, onClose }: Props) {
  const files = useFileList()
  const toast = useToast()
  const [over, setOver] = useState(false)

  const add = async (picked: File[]) => {
    const tooBig = picked.filter((f) => f.size > MAX_UPLOAD)
    const good = picked.filter((f) => f.size <= MAX_UPLOAD)
    for (const file of good) projectFiles.write(file.name, new Uint8Array(await file.arrayBuffer()))
    if (tooBig.length) toast({ message: `${tooBig[0].name} is larger than 50 MB, so it was not added.` })
    else if (good.length) toast({ message: good.length === 1 ? `Added ${good[0].name}` : `Added ${good.length} files` })
  }
  const remove = (path: string) => {
    const data = projectFiles.bytes(path)
    projectFiles.remove(path)
    toast({ message: `Deleted ${path}`, undo: () => { if (data) projectFiles.write(path, data) } })
  }

  return (
    <div className="files" data-over={over || undefined}
      onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); add([...e.dataTransfer.files]) }}>
      <div className="files-head">
        <button className="btn btn-outline" onClick={() => pickFiles('', add)}><Upload size={15} />Upload</button>
        {onClose && <button className="icon-btn" aria-label="Close files" title="Close" onClick={onClose}><X size={17} /></button>}
      </div>
      {files.length ? (
        <ul>
          {files.map(({ path, size }) => {
            const text = projectFiles.text(path) !== null
            const icon = path.endsWith('.py') ? <img src={pythonIcon} alt="" width="16" height="16" /> : text ? <FileText size={16} /> : <FileIcon size={16} />
            return (
              <li key={path}>
                {onOpen && text ? <button className="files-name" title={`Open ${path}`} onClick={() => onOpen(path)}>{icon}<span>{path}</span></button>
                  : <span className="files-name" title={path}>{icon}<span>{path}</span></span>}
                <small>{sizeText(size)}</small>
                <button className="icon-btn" aria-label={`Download ${path}`} title="Download"
                  onClick={() => download(path.split('/').at(-1)!, projectFiles.bytes(path)!, 'application/octet-stream')}><Download size={15} /></button>
                <button className="icon-btn" aria-label={`Delete ${path}`} title="Delete" onClick={() => remove(path)}><Trash2 size={15} /></button>
              </li>
            )
          })}
        </ul>
      ) : <p className="files-note">No files yet.</p>}
      <p className="files-note">Files your programs create appear here. Programs open them by name, for example <code>open("data.txt")</code>.</p>
    </div>
  )
}
