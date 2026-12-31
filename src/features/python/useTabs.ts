import { useEffect } from 'react'
import { isNotebook } from '@/features/shared/openNotebook'
import { folderOf, joinPath } from '@/lib/fileNames'
import { projectFiles, useFileList } from '@/storage/projectFiles'
import { useStored } from '@/storage/useStored'
import { STARTER } from './starter'

const isPython = (path: string) => path.endsWith('.py')

/** There is always at least one program to edit. Also runs before the screen is first shown. */
export function ensureProgram() {
  if (!projectFiles.getList().some((f) => isPython(f.path))) projectFiles.write('main.py', STARTER)
}

/** Which files are open in the editor. The files themselves live in projectFiles. */
export function useTabs() {
  const files = useFileList()
  const [tabs, setTabs] = useStored('tabs', { open: ['main.py'], active: 'main.py' }, { quiet: true })
  useEffect(ensureProgram, [files])
  // Follow files that are renamed or moved, here or in the explorer.
  useEffect(() => projectFiles.onMove((from, to) => {
    const follow = (path: string) => (path === from ? to : path)
    setTabs((now) => ({ open: now.open.map(follow), active: follow(now.active) }))
  }), [setTabs])

  // A program or the Files panel may have deleted an open file.
  let open = tabs.open.filter((path) => !isNotebook(path) && files.some((f) => f.path === path))
  if (!open.length) open = files.map((f) => f.path).filter(isPython).slice(0, 1)
  const active = open.includes(tabs.active) ? tabs.active : (open[0] ?? '')

  const show = (path: string) => setTabs({ open: open.includes(path) ? open : [...open, path], active: path })
  const close = (path: string) => {
    const at = open.indexOf(path)
    const rest = open.filter((p) => p !== path)
    setTabs({ open: rest, active: path === active ? rest[Math.min(at, rest.length - 1)] : active })
  }
  const create = (name: string, text: string) => {
    const path = projectFiles.freeName(name)
    projectFiles.write(path, text)
    show(path)
  }
  /** Renames the open file, in the same folder. Returns false if the name is taken. */
  const rename = (name: string) => projectFiles.move(active, joinPath(folderOf(active), name))

  return {
    open,
    active,
    show,
    close,
    create,
    rename,
    /** What Run runs: the open file, or a program when a data file is open. */
    script: isPython(active) ? active : open.find(isPython) ?? 'main.py',
  }
}
export type Tabs = ReturnType<typeof useTabs>
