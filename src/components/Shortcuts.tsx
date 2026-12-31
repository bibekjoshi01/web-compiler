import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { modKey } from '../lib/platform'

const groups: [string, [string, string][]][] = [
  ['Run', [
    [`${modKey} Enter`, 'Run the program or the current cell'],
    ['Shift Enter', 'Run cell and go to the next'],
    ['Alt Enter', 'Run cell and add one below'],
  ]],
  ['Notebook, while not typing in a cell', [
    ['↑ ↓', 'Move between cells'],
    ['Enter', 'Start typing in the cell'],
    ['A', 'Add a cell above'],
    ['B', 'Add a cell below'],
    ['M', 'Change to text'],
    ['Y', 'Change to code'],
    ['D D', 'Delete the cell'],
    ['Z', 'Undo delete'],
    [`${modKey} Z`, 'Undo delete, from anywhere'],
  ]],
  ['Python program or shell', [
    ['Ctrl D', 'End the input'],
    ['↑ ↓', 'Earlier commands, in the shell'],
  ]],
  ['While typing', [
    ['Esc', 'Stop typing, so the keys above work'],
    [`${modKey} /`, 'Turn lines into comments'],
    [`${modKey} F`, 'Find in code'],
  ]],
]

export function Shortcuts({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (open) dialog.current?.showModal()
    else dialog.current?.close()
  }, [open])
  return (
    <dialog ref={dialog} className="dialog" aria-labelledby="shortcuts-title" onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="dialog-body">
        <header><h2 id="shortcuts-title">Keyboard shortcuts</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
        {groups.map(([title, rows]) => (
          <section key={title}>
            <h3>{title}</h3>
            <dl>{rows.map(([keys, text]) => (
              <div key={keys}><dt>{text}</dt><dd>{keys.split(' ').map((k, i) => <kbd key={i}>{k}</kbd>)}</dd></div>
            ))}</dl>
          </section>
        ))}
      </div>
    </dialog>
  )
}

export const openShortcuts = () => window.dispatchEvent(new Event('tabflux:shortcuts'))
