import { useRef } from 'react'
import { MAX_NAME } from '@/lib/fileNames'

interface Props {
  name: string
  extension: string
  editing: boolean
  onEditing: (editing: boolean) => void
  onRename: (name: string) => void
}

const withoutEnd = (text: string, end: string) => (end && text.endsWith(end) ? text.slice(0, -end.length) : text)

/** Click to rename. The extension is always kept. */
export function FileName({ name, extension, editing, onEditing, onRename }: Props) {
  const cancelled = useRef(false)
  if (!editing)
    return <h1 className="file-name"><button title={`${name} (click to rename)`} onClick={() => { cancelled.current = false; onEditing(true) }}>{name}</button></h1>
  const stem = withoutEnd(name, extension)
  return (
    <input className="file-name-input" aria-label="File name" maxLength={MAX_NAME - extension.length} defaultValue={stem} autoFocus spellCheck={false}
      onFocus={(e) => { cancelled.current = false; e.target.select() }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') cancelled.current = true
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
      }}
      onBlur={(e) => {
        let next = e.target.value.replace(/[\\/:*?"<>|]/g, '').trim()
        next = withoutEnd(next, extension)
        if (next && !cancelled.current) onRename(next + extension)
        onEditing(false)
      }} />
  )
}
