import type { ComponentType } from 'react'
import jupyterIcon from './assets/jupyter.svg'
import pythonIcon from './assets/python.svg'
import { NotebookWorkspace } from './notebook/NotebookWorkspace'
import { PythonWorkspace } from './python/PythonWorkspace'

export interface Workspace {
  id: string
  label: string
  /** URL of the language's full-colour logo. */
  icon: string
  View: ComponentType
}

/** The left rail. Add a language by adding one entry here. */
export const workspaces: Workspace[] = [
  { id: 'python', label: 'Python', icon: pythonIcon, View: PythonWorkspace },
  { id: 'notebook', label: 'Notebook', icon: jupyterIcon, View: NotebookWorkspace },
]
