import { projectFiles, useFileText } from '@/storage/projectFiles'
import { CodeEditor } from '@/ui/CodeEditor'
import { Dialog } from '@/ui/Dialog'

/** Edits a project file where there is no editor pane, such as beside a notebook. */
export function FileEditor({ path, onClose }: { path: string; onClose: () => void }) {
  const text = useFileText(path)
  return (
    <Dialog title={path} wide open={text !== null} onClose={onClose}>
      <div className="file-editor">
        <CodeEditor fill autoFocus value={text ?? ''} label={`Text in ${path}`} language={path.endsWith('.py') ? 'python' : 'text'}
          onChange={(next) => projectFiles.write(path, next)} />
      </div>
      <p className="dialog-note">Saved as you type.</p>
    </Dialog>
  )
}
