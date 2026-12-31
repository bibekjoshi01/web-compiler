import { use, useEffect, useMemo, useRef } from 'react'
import CodeMirror, { type ReactCodeMirrorRef } from '@uiw/react-codemirror'
import { undoDepth } from '@codemirror/commands'
import { python } from '@codemirror/lang-python'
import { HighlightStyle, indentUnit, syntaxHighlighting, type LanguageSupport } from '@codemirror/language'
import { Prec } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import { EditorOptions } from './EditorOptions'

// Colours are CSS variables, so the light/dark switch needs no editor rebuild.
const theme = EditorView.theme({
  '&': { backgroundColor: 'transparent', color: 'var(--ink)', fontSize: 'var(--code-size)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.65' },
  '.cm-content': { caretColor: 'var(--accent)', padding: '12px 0' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '.cm-gutters': { backgroundColor: 'transparent', color: 'var(--faint)', border: 'none' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 14px 0 16px', minWidth: '46px' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'transparent' },
  '&.cm-focused .cm-activeLine, &.cm-focused .cm-activeLineGutter': { backgroundColor: 'var(--line-active)' },
  '&.cm-focused .cm-activeLineGutter': { color: 'var(--ink)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': {
    backgroundColor: 'var(--selection)',
  },
  '.cm-placeholder': { color: 'var(--faint)' },
  '.cm-panels': { backgroundColor: 'var(--paper)', color: 'var(--ink)', borderColor: 'var(--line)' },
  '.cm-tooltip': { backgroundColor: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: '8px' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--accent)', color: 'var(--on-accent)' },
})
const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier], color: 'var(--c-keyword)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--c-string)' },
  { tag: [t.number, t.bool, t.null], color: 'var(--c-number)' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.className], color: 'var(--c-function)' },
  { tag: t.comment, color: 'var(--muted)' },
  { tag: t.heading, fontWeight: '700' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.link, color: 'var(--accent-text)' },
])
const base = [theme, syntaxHighlighting(highlight), indentUnit.of('    ')]

/** A request to show a line. Make a new object each time. */
export interface Jump { line: number }
const finished = new WeakSet<Jump>() // So that opening the file again later does not repeat it.

export interface EditorProps {
  value: string
  onChange: (value: string) => void
  label: string
  /** Other languages are passed in, so that only the screens that use them download them. */
  language?: 'python' | 'text' | LanguageSupport
  /** Always wrap long lines, whatever the setting. */
  wrap?: boolean
  lineNumbers?: boolean
  autoFocus?: boolean
  fill?: boolean
  /** These keys always count as handled. */
  keys?: Record<string, () => void>
  placeholder?: string
  /** Called for Ctrl/Cmd+Z when there is no typing left to undo. */
  onUndoEmpty?: () => void
  onCursor?: (line: number, column: number) => void
  editorRef?: React.Ref<ReactCodeMirrorRef>
  jump?: Jump
}

export default function CodeMirrorEditor({ value, onChange, label, language = 'python', wrap, lineNumbers = true, autoFocus, fill, keys, onUndoEmpty, placeholder, onCursor, editorRef, jump }: EditorProps) {
  const { wordWrap, autocomplete } = use(EditorOptions)
  // Key handlers read through a ref so they never act on stale state.
  const latest = useRef(keys)
  latest.current = keys
  const cursor = useRef(onCursor)
  cursor.current = onCursor
  const undoEmpty = useRef(onUndoEmpty)
  undoEmpty.current = onUndoEmpty
  const view = useRef<EditorView | null>(null)
  const goToLine = () => requestAnimationFrame(() => {
    if (!jump || !view.current || finished.has(jump)) return
    finished.add(jump)
    const { doc } = view.current.state
    const line = doc.line(Math.min(jump.line, doc.lines))
    const at = line.from + line.text.search(/\S|$/)
    view.current.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: 'center' }) })
    view.current.focus()
  })
  useEffect(() => { goToLine() }, [jump])
  const names = Object.keys(keys ?? {}).join(' ')
  const extensions = useMemo(
    () => [
      ...base,
      EditorView.contentAttributes.of({ 'aria-label': label }),
      EditorView.updateListener.of(({ selectionSet, docChanged, state }) => {
        if (!cursor.current || !(selectionSet || docChanged)) return
        const { head } = state.selection.main
        const line = state.doc.lineAt(head)
        cursor.current(line.number, head - line.from + 1)
      }),
      ...(language === 'python' ? [python()] : language === 'text' ? [] : [language]),
      ...(wordWrap || wrap ? [EditorView.lineWrapping] : []),
      Prec.highest(keymap.of([{ key: 'Mod-z', run: (view) => {
        if (!undoEmpty.current || undoDepth(view.state)) return false
        undoEmpty.current()
        return true
      } }])),
      Prec.highest(
        keymap.of(names.split(' ').filter(Boolean).map((key) => ({
          key,
          run: () => { latest.current?.[key]?.(); return true },
        }))),
      ),
    ],
    [label, language, names, wordWrap, wrap],
  )
  return (
    <CodeMirror ref={editorRef} onCreateEditor={(created) => { view.current = created; goToLine() }} className={fill ? 'editor editor-fill' : 'editor'} value={value} onChange={onChange}
      extensions={extensions} theme="none" autoFocus={autoFocus} placeholder={placeholder} height={fill ? '100%' : undefined}
      basicSetup={{ lineNumbers, foldGutter: false, tabSize: 4, autocompletion: autocomplete, highlightActiveLineGutter: lineNumbers, highlightActiveLine: lineNumbers }} />
  )
}
