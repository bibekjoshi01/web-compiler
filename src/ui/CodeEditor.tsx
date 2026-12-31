import { lazy, Suspense } from 'react'
import type { EditorProps } from './CodeMirrorEditor'

export type { Jump } from './CodeMirrorEditor'

const load = () => import('./CodeMirrorEditor')
const Editor = lazy(load)
load().catch(() => {}) // Start now, before the first editor is drawn.

/** The code editor. Shows the code as plain text for the moment before the editor has been downloaded. */
export function CodeEditor(props: EditorProps) {
  return (
    <Suspense fallback={<pre className="editor-loading" data-plain={props.lineNumbers === false || undefined}>{props.value}</pre>}>
      <Editor {...props} />
    </Suspense>
  )
}
