import { baseName, folderOf } from './fileNames'

export interface TreeRow { path: string; name: string; depth: number; isFolder: boolean; size: number }

/** The visible rows of the explorer: folders first, then files, skipping what is inside closed folders. */
export function treeRows(files: { path: string; size: number }[], folders: string[], closed: string[]): TreeRow[] {
  const children = new Map<string, TreeRow[]>()
  const add = (path: string, isFolder: boolean, size = 0) => {
    const parent = folderOf(path)
    const row = { path, name: baseName(path), depth: path.split('/').length - 1, isFolder, size }
    children.set(parent, [...(children.get(parent) ?? []), row])
  }
  folders.forEach((path) => add(path, true))
  files.forEach(({ path, size }) => add(path, false, size))
  const list = (folder: string): TreeRow[] =>
    (children.get(folder) ?? [])
      .sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name))
      .flatMap((row) => [row, ...(row.isFolder && !closed.includes(row.path) ? list(row.path) : [])])
  return list('')
}
