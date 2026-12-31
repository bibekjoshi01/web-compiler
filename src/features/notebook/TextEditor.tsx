import { useRef } from 'react'
import { Bold, Code, Heading, Italic, Link, List, ListOrdered } from 'lucide-react'
import { markdown } from '@codemirror/lang-markdown'
import type { ReactCodeMirrorRef } from '@uiw/react-codemirror'
import { CodeEditor } from '@/ui/CodeEditor'

const language = markdown()

const tools = [
  { label: 'Heading', icon: Heading, line: '## ' },
  { label: 'Bold', icon: Bold, wrap: ['**', '**'] },
  { label: 'Italic', icon: Italic, wrap: ['*', '*'] },
  { label: 'Code', icon: Code, wrap: ['`', '`'] },
  { label: 'Link', icon: Link, wrap: ['[', '](https://)'] },
  { label: 'Bulleted list', icon: List, line: '- ' },
  { label: 'Numbered list', icon: ListOrdered, line: '1. ' },
]

interface Props {
  value: string
  label: string
  html: string
  keys: Record<string, () => void>
  onChange: (value: string) => void
  onUndoEmpty: () => void
}

/** Markdown on the left, live preview on the right, as in Colab. */
export function TextEditor({ value, label, html, keys, onChange, onUndoEmpty }: Props) {
  const editor = useRef<ReactCodeMirrorRef>(null)

  const apply = ({ line, wrap }: (typeof tools)[number]) => {
    const view = editor.current?.view
    if (!view) return
    const { from, to } = view.state.selection.main
    if (wrap) {
      const text = view.state.sliceDoc(from, to) || 'text'
      const start = from + wrap[0].length
      view.dispatch({ changes: { from, to, insert: wrap[0] + text + wrap[1] }, selection: { anchor: start, head: start + text.length } })
    } else if (line) {
      const { doc } = view.state
      const changes = []
      for (let n = doc.lineAt(from).number; n <= doc.lineAt(to).number; n++) changes.push({ from: doc.line(n).from, insert: line })
      const change = view.state.changes(changes)
      view.dispatch({ changes: change, selection: { anchor: change.mapPos(to, 1) } })
    }
    view.focus()
  }

  return (
    <div className="text-editor">
      <div className="text-tools">
        {tools.map((tool) => (
          <button key={tool.label} className="icon-btn" aria-label={tool.label} title={tool.label}
            onPointerDown={(e) => e.preventDefault()} onClick={() => apply(tool)}><tool.icon size={16} /></button>
        ))}
      </div>
      <div className="text-panes">
        <CodeEditor editorRef={editor} value={value} label={label} language={language} wrap lineNumbers={false} autoFocus keys={keys} onUndoEmpty={onUndoEmpty} onChange={onChange} />
        <div className="prose" aria-label="Preview">
          {value.trim() ? <div dangerouslySetInnerHTML={{ __html: html }} /> : <p className="faint">Preview appears here</p>}
        </div>
      </div>
    </div>
  )
}
