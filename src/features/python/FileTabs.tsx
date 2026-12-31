import { useEffect, useRef } from 'react'
import { Plus, X } from 'lucide-react'
import { FileKindIcon } from '@/features/shared/FileRow'
import { baseName } from '@/lib/fileNames'
import { useUnsaved } from '@/storage/useStored'
import { FileName } from '@/ui/FileName'
import { useToast } from '@/ui/Toast'
import { UnsavedDot } from '@/ui/UnsavedDot'
import type { Tabs } from './useTabs'

const extensionOf = (path: string) => path.match(/\.[^./]+$/)?.[0] ?? ''

interface Props {
  tabs: Tabs
  renaming: boolean
  onRenaming: (renaming: boolean) => void
}

export function FileTabs({ tabs, renaming, onRenaming }: Props) {
  const { open, active } = tabs
  const list = useRef<HTMLDivElement>(null)
  const toast = useToast()

  useEffect(() => {
    list.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])

  /** Adds the folder when two open files have the same name. */
  const label = (path: string) => (open.some((p) => p !== path && baseName(p) === baseName(path)) ? path : baseName(path))

  const rename = (to: string) => {
    if (!tabs.rename(to)) toast({ message: `There is already a file called ${to}.` })
  }

  return (
    <div className="file-tabs" ref={list}>
      {open.map((path) => (
        <div key={path} className="file-tab" data-active={path === active || undefined}>
          <FileKindIcon path={path} />
          {path === active
            ? <FileName name={baseName(path)} extension={extensionOf(path)} editing={renaming} onEditing={onRenaming} onRename={rename} />
            : <button className="file-switch" title={path} onClick={() => { onRenaming(false); tabs.show(path) }}>{label(path)}</button>}
          <TabEnd path={path} onClose={open.length > 1 ? () => tabs.close(path) : undefined} />
        </div>
      ))}
      <button className="icon-btn" aria-label="New file" title="New file" onClick={() => { tabs.create('untitled.py', ''); onRenaming(true) }}><Plus size={16} /></button>
    </div>
  )
}

/** The unsaved dot, which gives way to the close button when pointed at. */
function TabEnd({ path, onClose }: { path: string; onClose?: () => void }) {
  const unsaved = useUnsaved('files', path)
  return (
    <span className="file-end">
      <UnsavedDot on={unsaved} />
      {onClose && <button className="file-close" aria-label={`Close ${path}`} title="Close (the file is kept in Files)" onClick={onClose}><X size={13} /></button>}
    </span>
  )
}
