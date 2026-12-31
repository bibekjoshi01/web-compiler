import type { DragEvent } from 'react'
import { ChevronDown, ChevronRight, Download, File as FileIcon, FilePlus, FileText, Folder, PencilLine, Trash2 } from 'lucide-react'
import jupyterIcon from '@/assets/jupyter.svg'
import pythonIcon from '@/assets/python.svg'
import type { TreeRow } from '@/lib/fileTree'
import { NameInput } from './NameInput'

const sizeText = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`

export function FileKindIcon({ path, isText = true }: { path: string; isText?: boolean }) {
  if (path.endsWith('.py')) return <img src={pythonIcon} alt="" width="16" height="16" />
  if (path.endsWith('.ipynb')) return <img src={jupyterIcon} alt="" width="16" height="16" />
  return isText ? <FileText size={16} /> : <FileIcon size={16} />
}

/** Lines names up under their folder. */
export const indent = (depth: number) => ({ paddingLeft: 16 + depth * 14 })

interface Props {
  row: TreeRow
  isText: boolean
  isOpen: boolean
  active: boolean
  renaming: boolean
  dropTarget: boolean
  onOpen: () => void
  onNewFile: () => void
  onRename: (name: string) => boolean
  onRenaming: (renaming: boolean) => void
  onDownload: () => void
  onDelete: () => void
  onDragStart: (e: DragEvent) => void
  onDragOver: (e: DragEvent) => void
  onDrop: (e: DragEvent) => void
}

export function FileRow({ row, isText, isOpen, active, renaming, dropTarget, onOpen, onNewFile, onRename, onRenaming, onDownload, onDelete, ...drag }: Props) {
  const { path, name, depth, isFolder, size } = row
  const icon = isFolder ? <>{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}<Folder size={16} /></> : <FileKindIcon path={path} isText={isText} />
  if (renaming)
    return <li><span className="files-new" style={indent(depth)}>{icon}<NameInput label={`New name for ${path}`} initial={name} onSubmit={onRename} onClose={() => onRenaming(false)} /></span></li>
  return (
    <li data-active={active || undefined} data-drop={dropTarget || undefined} draggable {...drag}>
      {isFolder || isText
        ? <button className="files-name" style={indent(depth)} title={path} aria-expanded={isFolder ? isOpen : undefined} onClick={onOpen}>{icon}<span>{name}</span></button>
        : <span className="files-name" style={indent(depth)} title={path}>{icon}<span>{name}</span></span>}
      {!isFolder && <small>{sizeText(size)}</small>}
      <span className="files-actions">
        {isFolder && <button className="icon-btn" aria-label={`New file in ${path}`} title="New file here" onClick={onNewFile}><FilePlus size={15} /></button>}
        <button className="icon-btn" aria-label={`Rename ${path}`} title="Rename" onClick={() => onRenaming(true)}><PencilLine size={15} /></button>
        {!isFolder && <button className="icon-btn" aria-label={`Download ${path}`} title="Download" onClick={onDownload}><Download size={15} /></button>}
        <button className="icon-btn" aria-label={`Delete ${path}`} title="Delete" onClick={onDelete}><Trash2 size={15} /></button>
      </span>
    </li>
  )
}
