import type { ComponentType } from 'react'
import jupyterIcon from '@/assets/jupyter.svg'
import pythonIcon from '@/assets/python.svg'
import { notebookRunner, scriptRunner } from '@/engine'
import { NotebookWorkspace } from '@/features/notebook/NotebookWorkspace'
import { PythonWorkspace } from '@/features/python/PythonWorkspace'

export interface Workspace {
  id: string
  label: string
  /** URL of the language's full-colour logo. */
  icon: string
  View: ComponentType
  /** Starts loading in the background when the workspace is opened. */
  warm: () => void
}

/** The left rail. Add a language by adding one entry here. */
export const workspaces: Workspace[] = [
  { id: 'python', label: 'Python', icon: pythonIcon, View: PythonWorkspace, warm: () => scriptRunner.warm() },
  { id: 'notebook', label: 'Notebook', icon: jupyterIcon, View: NotebookWorkspace, warm: () => notebookRunner.warm() },
]
