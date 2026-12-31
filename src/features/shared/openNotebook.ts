import { useSyncExternalStore } from 'react'
import { projectFiles } from '@/storage/projectFiles'
import { loaded, save } from '@/storage/store'

// Which notebook is open. Kept outside the notebook screen, because the explorer in the
// Python screen can open one too.

const KEY = 'openNotebook'
interface Open {
  path: string | null
  /** Changes when another notebook is opened, but not when the open one is renamed. */
  session: number
}
let open: Open | null = null
let running = false
const listeners = new Set<() => void>()

export const getOpenNotebook = () => (open ??= { path: (loaded.state.get(KEY) as string) ?? null, session: 0 })

function set(next: Open) {
  open = next
  save('state', KEY, next.path, true)
  listeners.forEach((listener) => listener())
}
projectFiles.onMove((from, to) => {
  if (getOpenNotebook().path === from) set({ ...getOpenNotebook(), path: to })
})

/** Returns false while the open notebook is running, because switching would end it. */
export function openNotebook(path: string) {
  const now = getOpenNotebook()
  if (now.path === path && projectFiles.has(path)) return true
  if (running) return false
  set({ path, session: now.session + 1 })
  return true
}
export const setNotebookRunning = (value: boolean) => { running = value }
export const isNotebook = (path: string) => path.endsWith('.ipynb')

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export const useOpenNotebook = () => useSyncExternalStore(subscribe, getOpenNotebook)
