import { openNotebook, getOpenNotebook, isNotebook } from '@/features/shared/openNotebook'
import { projectFiles } from '@/storage/projectFiles'
import { loaded, save } from '@/storage/store'
import { blankNotebook, parseNotebook, serializeNotebook, type Notebook } from './ipynb'
import { starterNotebook } from './starter'

/** Adds a notebook to the project files and opens it. Returns its path. */
export function addNotebook(name: string, book: Notebook) {
  const path = projectFiles.freeName(name)
  projectFiles.write(path, serializeNotebook(book))
  openNotebook(path)
  return path
}
export const newNotebook = () => addNotebook('Untitled.ipynb', blankNotebook())
/** Throws if the text is not a notebook. */
export const importNotebook = (name: string, text: string) => addNotebook(name, parseNotebook(name, text))

/** Runs once, before the screen is first shown. */
export function prepareNotebooks() {
  const old = loaded.state.get('notebook') as (Notebook & { name?: string }) | undefined
  if (old) {
    // Earlier versions kept a single notebook apart from the project files.
    const path = projectFiles.freeName(old.name || 'notebook.ipynb')
    projectFiles.write(path, serializeNotebook(old))
    loaded.state.delete('notebook')
    save('state', 'notebook', undefined)
    if (!getOpenNotebook().path) openNotebook(path)
  } else if (!getOpenNotebook().path && !projectFiles.getList().some((f) => isNotebook(f.path))) {
    addNotebook('notebook.ipynb', starterNotebook())
  }
}
