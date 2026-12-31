import { Plus } from 'lucide-react'
import type { NewType } from './useNotebook'

/** The "+ Code / + Text" buttons between cells, and always visible after the last one. */
export function AddCell({ onAdd, end }: { onAdd: (type: NewType) => void; end?: boolean }) {
  return (
    <div className="add-cell" data-end={end || undefined}>
      <button onClick={() => onAdd('code')}><Plus size={14} />Code</button>
      <button onClick={() => onAdd('markdown')}><Plus size={14} />Text</button>
    </div>
  )
}
