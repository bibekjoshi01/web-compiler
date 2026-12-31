import { modKey } from '@/lib/platform'
import { Dialog } from '@/ui/Dialog'
import { useOpenEvent } from './useOpenEvent'

const EVENT = 'tabflux:shortcuts'
export const openShortcuts = () => window.dispatchEvent(new Event(EVENT))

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

export function Shortcuts() {
  const [open, close] = useOpenEvent(EVENT)
  return (
    <Dialog title="Keyboard shortcuts" open={open} onClose={close}>
      {groups.map(([title, rows]) => (
        <section key={title}>
          <h3>{title}</h3>
          <dl>{rows.map(([keys, text]) => (
            <div key={keys}><dt>{text}</dt><dd>{keys.split(' ').map((k, i) => <kbd key={i}>{k}</kbd>)}</dd></div>
          ))}</dl>
        </section>
      ))}
    </Dialog>
  )
}
