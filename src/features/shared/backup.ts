import type { Unzipped, Zippable } from 'fflate'
import { baseName } from '@/lib/fileNames'
import { projectFiles, type Change } from '@/storage/projectFiles'
import { beforeClose } from '@/storage/store'

const MAX_SIZE = 500 * 1024 * 1024 // Unpacked. More would fill the memory of the page.

/** Notebook edits reach their file a moment after typing. */
const finishEdits = () => beforeClose.forEach((finish) => finish())

/** Every file and folder of the project, as a zip. */
export async function createBackup() {
  const { zip } = await import('fflate')
  finishEdits()
  const content: Zippable = {}
  for (const folder of projectFiles.getFolders()) content[`${folder}/`] = new Uint8Array()
  for (const { path } of projectFiles.getList()) content[path] = projectFiles.bytes(path)!
  return new Promise<Uint8Array>((resolve, reject) => zip(content, (error, data) => (error ? reject(error) : resolve(data))))
}

/** Files that computers add to zips, and paths that would leave the project. */
const unwanted = (path: string) => /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|\._[^/]*|\.{1,2})(\/|$)/.test(path)

/** Reads a backup, or any other zip. Throws a message for the learner if it cannot be used. */
export async function readBackup(file: File): Promise<Change[]> {
  const { unzip } = await import('fflate')
  const packed = new Uint8Array(await file.arrayBuffer())
  let size = 0
  const content = await new Promise<Unzipped>((resolve, reject) => {
    const filter = ({ name, originalSize }: { name: string; originalSize: number }) => !unwanted(name) && (size += originalSize) <= MAX_SIZE
    unzip(packed, { filter }, (error, data) => (error ? reject(error) : resolve(data)))
  }).catch(() => { throw new Error(`${file.name} is not a zip file, or it is damaged.`) })
  if (size > MAX_SIZE) throw new Error(`${file.name} is larger than 500 MB when unpacked, so it was not restored.`)

  const changes = Object.entries(content).flatMap(([name, data]): Change[] => {
    const path = name.replaceAll('\\', '/').split('/').filter(Boolean).join('/')
    return path && !unwanted(path) ? [[path, /[\\/]$/.test(name) ? null : data]] : []
  })
  if (!changes.length) throw new Error(`There are no files in ${file.name}.`)
  return changes
}

const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, i) => byte === b[i])

/** Leaves out what the project already has, and lists the files that would be replaced. */
export function compareBackup(backup: Change[]) {
  finishEdits()
  const conflicts: string[] = []
  const changes = backup.filter(([path, data]) => {
    if (!data) return projectFiles.isFree(path)
    const now = projectFiles.bytes(path)
    if (now && same(now, data as Uint8Array)) return false
    if (now) conflicts.push(path)
    return true
  })
  return { changes, conflicts }
}

/** Adds the files to the project. Returns a function that undoes it. */
export function restoreBackup(changes: Change[], keepBoth: boolean) {
  finishEdits()
  const undo: Change[] = []
  for (const [path, data] of changes) {
    if (projectFiles.isFree(path) || (projectFiles.bytes(path) && !keepBoth)) undo.unshift(...projectFiles.apply([[path, data]]))
    else if (data) {
      // Beside the file that has this name, or at the top level if a file and a folder clash.
      const folder = projectFiles.bytes(path) ? path.slice(0, -baseName(path).length - 1) : ''
      undo.unshift(...projectFiles.apply([[projectFiles.freeName(baseName(path), folder), data]]))
    }
  }
  return () => { projectFiles.apply(undo) }
}
