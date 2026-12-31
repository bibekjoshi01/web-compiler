import { useRef } from 'react'
import { Check, CloudAlert } from 'lucide-react'
import { useSaveState } from '@/storage/useStored'

interface Props {
  name: string
  extension: string
  editing: boolean
  onEditing: (editing: boolean) => void
  onRename: (name: string) => void
}

/** Click to rename. The extension is always kept. */
export function FileName({ name, extension, editing, onEditing, onRename }: Props) {
  const cancelled = useRef(false)
  if (!editing)
    return <h1 className="file-name"><button title="Rename" onClick={() => { cancelled.current = false; onEditing(true) }}>{name}</button></h1>
  const stem = name.endsWith(extension) ? name.slice(0, -extension.length) : name
  return (
    <input className="file-name-input" aria-label="File name" defaultValue={stem} autoFocus spellCheck={false}
      onFocus={(e) => { cancelled.current = false; e.target.select() }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') cancelled.current = true
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
      }}
      onBlur={(e) => {
        let next = e.target.value.replace(/[\\/:*?"<>|]/g, '').trim()
        if (next.endsWith(extension)) next = next.slice(0, -extension.length)
        if (next && !cancelled.current) onRename(next + extension)
        onEditing(false)
      }} />
  )
}

export function SaveStatus() {
  const state = useSaveState()
  if (state === 'failed')
    return <span className="save-state failed" title="Browser storage is full or blocked. Download the file to keep it."><CloudAlert size={14} />Not saved</span>
  return <span className="save-state" title="Saved in this browser only">{state === 'saving' ? 'Saving…' : <><Check size={14} />Saved</>}</span>
}
