import { memo, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Code, CopyPlus, Eraser, LoaderCircle, Pencil, Play, Square, Trash2, Type, X } from 'lucide-react'
import { marked } from 'marked'
import { CodeEditor, type Jump } from '@/ui/CodeEditor'
import { Hint } from '@/ui/Hint'
import { Menu } from '@/ui/Menu'
import { formatTime } from '@/lib/time'
import type { Cell } from './ipynb'
import { OutputView, clean } from './OutputView'
import { TextEditor } from './TextEditor'
import type { CellResult } from './useCellRunner'

export type After = 'stay' | 'next' | 'insert'

export interface CellActions {
  edit: (id: string, source: string) => void
  select: (id: string) => void
  setEditing: (id: string, editing: boolean) => void
  run: (id: string, after: After) => void
  stop: () => void
  move: (id: string, by: -1 | 1) => void
  remove: (id: string) => void
  duplicate: (id: string) => void
  convert: (id: string, type: 'code' | 'markdown') => void
  clear: (id: string) => void
  undoDelete: () => void
}

interface Props {
  cell: Cell
  index: number
  last: boolean
  selected: boolean
  editing: boolean
  state: 'idle' | 'queued' | 'running'
  result?: CellResult
  busy: boolean
  actions: CellActions
}

export const CellView = memo(function CellView({ cell, index, last, selected, editing, state, result, busy, actions }: Props) {
  const { id } = cell
  const isCode = cell.type === 'code'
  const isText = cell.type === 'markdown'
  const html = useMemo(() => (isText ? clean(marked.parse(cell.source, { async: false })) : ''), [isText, cell.source])
  const [jump, setJump] = useState<Jump>()
  const errorLine = result?.at?.file === `Cell In[${cell.count}]` ? result.at.line : undefined
  const name = `${isCode ? 'Code' : isText ? 'Text' : 'Raw'} cell ${index + 1}`
  const stay = () => actions.run(id, 'stay')
  const keys = { 'Shift-Enter': () => actions.run(id, 'next'), 'Mod-Enter': stay, 'Ctrl-Enter': stay, 'Alt-Enter': () => actions.run(id, 'insert') }
  const onChange = (source: string) => actions.edit(id, source)
  const count = state === 'running' ? '*' : (cell.count ?? ' ')

  return (
    <article className="cell" data-type={cell.type} data-selected={selected || undefined} data-editing={editing || undefined}
      data-cell={id} tabIndex={-1} aria-label={name} onFocus={() => actions.select(id)} onPointerDown={() => actions.select(id)}>
      <div className="cell-gutter">
        {isCode && (
          <>
            <span className="cell-count" title={state === 'queued' ? 'Waiting to run' : undefined}>{state === 'queued' ? '[…]' : `[${count}]`}</span>
            {state === 'running' ? (
              <button className="cell-run" data-running aria-label={`Stop ${name.toLowerCase()}`} title="Stop" onClick={actions.stop}>
                <LoaderCircle size={28} strokeWidth={1.75} className="spin" /><Square size={9} fill="currentColor" />
              </button>
            ) : (
              <button className="cell-run" disabled={busy} aria-label={`Run ${name.toLowerCase()}`} title="Run cell (Shift+Enter)" onClick={stay}>
                <Play size={12} fill="currentColor" />
              </button>
            )}
            {result && state === 'idle' && (
              <span className="cell-result" data-ok={result.status === 'ok'} title={result.status === 'ok' ? 'Finished' : result.status === 'stopped' ? 'Stopped' : 'Ended with an error'}>
                {result.status === 'ok' ? <Check size={12} strokeWidth={3} /> : <X size={12} strokeWidth={3} />}{formatTime(result.ms)}
              </span>
            )}
          </>
        )}
      </div>
      <div className="cell-body">
        {isText && editing ? (
          <TextEditor value={cell.source} label={name} html={html} keys={keys} onUndoEmpty={actions.undoDelete} onChange={onChange} />
        ) : isText ? (
          <div className="prose" onDoubleClick={() => actions.setEditing(id, true)}>
            {cell.source.trim() ? <div dangerouslySetInnerHTML={{ __html: html }} /> : <p className="faint">Double-click to write text</p>}
          </div>
        ) : (
          <div className="cell-editor">
            <CodeEditor value={cell.source} label={name} language={isCode ? 'python' : 'text'} lineNumbers={false} jump={jump} keys={keys} onUndoEmpty={actions.undoDelete} onChange={onChange}
              placeholder={isCode ? 'Write Python code here' : undefined} />
          </div>
        )}
        {cell.outputs.length > 0 && (
          <div className="cell-output">{cell.outputs.map((o, i) => <OutputView key={i} output={o} />)}</div>
        )}
        {result?.hint && state === 'idle' && (
          <Hint text={result.hint} line={errorLine} onGoTo={errorLine && cell.source.includes('\n') ? () => setJump({ line: errorLine }) : undefined} />
        )}
      </div>
      <div className="cell-tools">
        <button className="icon-btn" aria-label="Move cell up" title="Move up" disabled={index === 0} onClick={() => actions.move(id, -1)}><ArrowUp size={15} /></button>
        <button className="icon-btn" aria-label="Move cell down" title="Move down" disabled={last} onClick={() => actions.move(id, 1)}><ArrowDown size={15} /></button>
        {isText && (
          <button className="icon-btn" aria-label={editing ? 'Finish editing' : 'Edit text'} title={editing ? 'Finish editing' : 'Edit'}
            onClick={() => actions.setEditing(id, !editing)}>{editing ? <Check size={15} /> : <Pencil size={14} />}</button>
        )}
        <button className="icon-btn" aria-label="Delete cell" title="Delete" disabled={state !== 'idle'} onClick={() => actions.remove(id)}><Trash2 size={15} /></button>
        <Menu label="More cell actions" items={[
          { label: 'Duplicate cell', icon: CopyPlus, onSelect: () => actions.duplicate(id) },
          isCode
            ? { label: 'Change to text', icon: Type, shortcut: 'M', disabled: state !== 'idle', onSelect: () => actions.convert(id, 'markdown') }
            : { label: 'Change to code', icon: Code, shortcut: 'Y', onSelect: () => actions.convert(id, 'code') },
          { label: 'Clear output', icon: Eraser, disabled: !cell.outputs.length || state !== 'idle', onSelect: () => actions.clear(id) },
        ]} />
      </div>
    </article>
  )
})
