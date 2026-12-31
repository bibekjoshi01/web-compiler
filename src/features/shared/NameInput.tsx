import { useRef } from 'react'

interface Props {
  label: string
  initial?: string
  placeholder?: string
  /** Returns false if the name cannot be used, which keeps the box open after Enter. */
  onSubmit: (name: string) => boolean
  onClose: () => void
}

/** Types a name directly in the explorer. Enter or clicking away accepts it, Esc cancels. */
export function NameInput({ label, initial = '', placeholder, onSubmit, onClose }: Props) {
  const closed = useRef(false)
  const close = () => { closed.current = true; onClose() }
  return (
    <input className="files-input" aria-label={label} placeholder={placeholder} defaultValue={initial}
      autoFocus spellCheck={false} autoCapitalize="off" autoComplete="off"
      onFocus={(e) => {
        closed.current = false
        const dot = initial.lastIndexOf('.')
        e.target.setSelectionRange(0, dot > 0 ? dot : initial.length)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
        if (e.key !== 'Enter') return
        const { value } = e.currentTarget
        if (!value.trim() || onSubmit(value)) close()
        else e.currentTarget.select()
      }}
      onBlur={(e) => {
        if (closed.current) return
        if (e.target.value.trim()) onSubmit(e.target.value)
        close()
      }} />
  )
}
