import type { ComponentType } from 'react'
import jupyterIcon from '@/assets/jupyter.svg'
import pythonIcon from '@/assets/python.svg'
import { notebookRunner, scriptRunner } from '@/engine'

export interface Workspace {
  id: string
  label: string
  /** URL of the language's full-colour logo. */
  icon: string
  /** Downloads the screen. Each one is a separate file, so the app opens quickly. */
  load: () => Promise<{ View: ComponentType; prepare?: () => void }>
  /** Starts loading in the background when the workspace is opened. */
  warm: () => void
}

/** The left rail. Add a language by adding one entry here. */
export const workspaces: Workspace[] = [
  {
    id: 'python', label: 'Python', icon: pythonIcon, warm: () => scriptRunner.warm(),
    load: () => import('@/features/python/PythonWorkspace').then((m) => ({ View: m.PythonWorkspace, prepare: m.ensureProgram })),
  },
  {
    id: 'notebook', label: 'Notebook', icon: jupyterIcon, warm: () => notebookRunner.warm(),
    load: () => import('@/features/notebook/NotebookWorkspace').then((m) => ({ View: m.NotebookWorkspace, prepare: m.prepareNotebooks })),
  },
]

export const workspaceFromUrl = () => workspaces.find((w) => `#${w.id}` === location.hash) ?? workspaces[0]
