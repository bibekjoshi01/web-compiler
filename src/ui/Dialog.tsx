import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface Props {
  title: string
  open: boolean
  wide?: boolean
  onClose: () => void
  children: ReactNode
}

export function Dialog({ title, open, wide, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    if (open) dialog.current?.showModal()
    else dialog.current?.close()
  }, [open])
  return (
    <dialog ref={dialog} className="dialog" data-wide={wide || undefined} aria-labelledby={id} onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close() }}>
      <div className="dialog-body">
        <header><h2 id={id}>{title}</h2>
          <button className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}><X size={18} /></button></header>
        {children}
      </div>
    </dialog>
  )
}
