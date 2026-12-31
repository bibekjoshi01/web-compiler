import { useEffect, useRef } from 'react'
import { FileText, Plus, X } from 'lucide-react'
import pythonIcon from '@/assets/python.svg'
import { FileName } from '@/ui/FileName'
import { useToast } from '@/ui/Toast'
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

  const rename = (to: string) => {
    if (!tabs.rename(to)) toast({ message: `There is already a file called ${to}.` })
  }

  return (
    <div className="file-tabs" ref={list}>
      {open.map((path) => (
        <div key={path} className="file-tab" data-active={path === active || undefined}>
          {path.endsWith('.py') ? <img src={pythonIcon} alt="" width="16" height="16" /> : <FileText size={15} />}
          {path === active
            ? <FileName name={path} extension={extensionOf(path)} editing={renaming} onEditing={onRenaming} onRename={rename} />
            : <button className="file-switch" onClick={() => { onRenaming(false); tabs.show(path) }}>{path}</button>}
          {open.length > 1 && (
            <button className="file-close" aria-label={`Close ${path}`} title="Close (the file is kept in Files)" onClick={() => tabs.close(path)}><X size={13} /></button>
          )}
        </div>
      ))}
      <button className="icon-btn" aria-label="New file" title="New file" onClick={() => { tabs.create('untitled.py', ''); onRenaming(true) }}><Plus size={16} /></button>
    </div>
  )
}
