import type { FileChange } from '@/storage/projectFiles'
import { post } from './channel'
import { HOME, runtime } from './runtime'

const known = new Map<string, string>() // Path to a stamp of the version the page has.

export function walk(folder: string, visit: (path: string, stat: any, isFolder: boolean) => void) {
  for (const name of runtime.py.FS.readdir(folder) as string[]) {
    if (name === '.' || name === '..' || name === '__pycache__') continue
    const path = `${folder}/${name}`
    const stat = runtime.py.FS.lstat(path)
    if (runtime.py.FS.isDir(stat.mode)) { visit(path, stat, true); walk(path, visit) }
    else if (runtime.py.FS.isFile(stat.mode)) visit(path, stat, false)
  }
}
const stampOf = (stat: any, isFolder: boolean) => (isFolder ? 'folder' : `${stat.size}:${+stat.mtime}`)

/** Tells the page about files the program created, changed or deleted. */
export function syncFiles() {
  try {
    const changes: FileChange[] = []
    const seen = new Set<string>()
    walk(HOME, (full, stat, isFolder) => {
      const path = full.slice(HOME.length + 1)
      seen.add(path)
      const stamp = stampOf(stat, isFolder)
      if (known.get(path) === stamp) return
      known.set(path, stamp)
      changes.push({ path, data: isFolder ? null : runtime.py.FS.readFile(full).slice() })
    })
    for (const path of known.keys()) {
      if (seen.has(path)) continue
      known.delete(path)
      changes.push({ path, data: null, removed: true })
    }
    if (changes.length) post({ type: 'files', changes }, changes.flatMap((c) => (c.data ? [c.data.buffer as ArrayBuffer] : [])))
  } catch (error) {
    console.warn('Could not sync files', error)
  }
}

export function applyFiles(changes: FileChange[]) {
  // Remove the deepest paths first, and create folders before their contents.
  for (const { path } of changes.filter((c) => c.removed).sort((a, b) => b.path.length - a.path.length)) {
    const full = `${HOME}/${path}`
    known.delete(path)
    try {
      if (runtime.py.FS.isDir(runtime.py.FS.stat(full).mode)) runtime.py.FS.rmdir(full)
      else runtime.py.FS.unlink(full)
    } catch { /* already gone */ }
  }
  for (const { path, data } of changes.filter((c) => !c.removed).sort((a, b) => a.path.length - b.path.length)) {
    const full = `${HOME}/${path}`
    try {
      runtime.py.FS.mkdirTree(data ? full.slice(0, full.lastIndexOf('/')) : full)
      if (data) runtime.py.FS.writeFile(full, data)
      known.set(path, stampOf(runtime.py.FS.stat(full), !data))
    } catch (error) {
      console.warn(`Could not write ${path}`, error)
    }
  }
}
