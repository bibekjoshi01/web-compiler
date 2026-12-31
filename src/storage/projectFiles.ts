import { useSyncExternalStore } from 'react'
import { folderOf, isInside, joinPath, shortName } from '@/lib/fileNames'
import { beforeClose, loaded, save } from './store'

/** `data` is null for a folder. */
export interface FileChange { path: string; data: Uint8Array | null; removed?: boolean }

type Data = string | Uint8Array | null
interface Entry {
  /** Text while it is being edited, bytes when written by Python, null for a folder. */
  data: Data
  size: number
  version: number
  /** Decoded once, when first needed. */
  text?: string | null
}
export interface FileInfo { path: string; size: number }
/** Something deleted, kept so that it can be put back. */
export type Removed = [path: string, data: Data][]
export type Change = [path: string, data: Data | undefined]

const encoder = new TextEncoder()
const bytesOf = (data: string | Uint8Array) => (typeof data === 'string' ? encoder.encode(data) : data)

function decode(data: Uint8Array) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(data)
    return text.includes('\0') ? null : text
  } catch {
    return null
  }
}

/** The learner's folder. Scripts, the shell and notebooks all see the same files. */
class ProjectFiles {
  private entries = new Map<string, Entry>()
  private clock = 0
  private listeners = new Set<() => void>()
  private moveListeners = new Set<(from: string, to: string) => void>()
  private list: FileInfo[] = []
  private folders: string[] = []

  load() {
    for (const [path, data] of loaded.files) this.put(path, data as Data)
    for (const path of loaded.files.keys()) this.makeParents(path)
    this.changed()
  }

  private changed() {
    const all = [...this.entries].sort(([a], [b]) => a.localeCompare(b))
    this.list = all.filter(([, e]) => e.data !== null).map(([path, { size }]) => ({ path, size }))
    this.folders = all.filter(([, e]) => e.data === null).map(([path]) => path)
    this.listeners.forEach((listener) => listener())
  }
  private put(path: string, data: Data) {
    const size = data === null ? 0 : typeof data === 'string' ? encoder.encode(data).length : data.length
    this.entries.set(path, { data, size, version: ++this.clock })
  }
  private set(path: string, data: Data) {
    this.put(path, data)
    save('files', path, data)
  }
  private drop(path: string) {
    this.entries.delete(path)
    save('files', path, undefined)
  }
  private makeParents(path: string) {
    for (let folder = folderOf(path); folder && !this.entries.has(folder); folder = folderOf(folder)) this.set(folder, null)
  }
  /** The path itself, and everything inside it if it is a folder. */
  private under(path: string) {
    return [...this.entries.keys()].filter((p) => p === path || isInside(p, path))
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  getList = () => this.list
  getFolders = () => this.folders
  /** Called for every file and folder that gets a new path. */
  onMove(listener: (from: string, to: string) => void) {
    this.moveListeners.add(listener)
    return () => { this.moveListeners.delete(listener) }
  }

  has(path: string) { return this.entries.has(path) }
  /** False if the path is taken, or one of its folders is really a file. */
  isFree(path: string) {
    for (let folder = folderOf(path); folder; folder = folderOf(folder)) {
      const entry = this.entries.get(folder)
      if (entry && entry.data !== null) return false
    }
    return !this.has(path)
  }
  bytes(path: string) {
    const data = this.entries.get(path)?.data
    return data == null ? null : bytesOf(data)
  }
  /** Null when the file is missing or is not text. */
  text(path: string): string | null {
    const entry = this.entries.get(path)
    if (!entry || entry.data === null) return null
    if (typeof entry.data === 'string') return entry.data
    if (entry.text === undefined) entry.text = decode(entry.data)
    return entry.text
  }

  write(path: string, data: string | Uint8Array) {
    this.makeParents(path)
    this.set(path, data)
    this.changed()
  }
  makeFolder(path: string) {
    this.makeParents(path)
    this.set(path, null)
    this.changed()
  }
  /** Deletes a file, or a folder with everything in it. */
  remove(path: string): Removed {
    beforeClose.forEach((flush) => flush()) // So that undo brings back the latest edits.
    const removed = this.under(path).map((p): Removed[number] => [p, this.entries.get(p)!.data])
    removed.forEach(([p]) => this.drop(p))
    this.changed()
    return removed
  }
  putBack(removed: Removed) {
    for (const [path, data] of removed) {
      if (this.has(path)) continue // Something new has taken its place.
      this.makeParents(path)
      this.set(path, data)
    }
    this.changed()
  }
  /** Changes several files at once. `undefined` deletes. Returns the changes that undo it. */
  apply(changes: Change[]): Change[] {
    const undo: Change[] = []
    const change = (path: string, data: Data | undefined) => {
      undo.unshift([path, this.entries.get(path)?.data])
      if (data === undefined) this.drop(path)
      else this.set(path, data)
    }
    for (const [path, data] of changes) {
      if (data === undefined) {
        if (this.under(path).length < 2) change(path, data) // Keep a folder that has gained a file.
        continue
      }
      const missing: string[] = []
      for (let folder = folderOf(path); folder && !this.has(folder); folder = folderOf(folder)) missing.unshift(folder)
      missing.forEach((folder) => change(folder, null))
      change(path, data)
    }
    this.changed()
    return undo
  }
  /** Renames or moves a file or folder. Returns false if that is not possible. */
  move(from: string, to: string) {
    if (from === to) return true
    if (!this.has(from) || isInside(to, from) || !this.isFree(to)) return false
    this.makeParents(to)
    for (const path of this.under(from)) {
      const { data } = this.entries.get(path)!
      const next = to + path.slice(from.length)
      this.drop(path)
      this.set(next, data)
      this.moveListeners.forEach((listener) => listener(path, next))
    }
    this.changed()
    return true
  }
  /** `name`, or `name2`, `name3`… if it is taken. Long names are cut. */
  freeName(name: string, folder = '') {
    for (let n = 1; ; n++) {
      const candidate = joinPath(folder, shortName(name, n === 1 ? '' : String(n)))
      if (!this.has(candidate)) return candidate
    }
  }

  /** What an interpreter that last saw `seen` is missing. Updates `seen`. */
  changesSince(seen: Map<string, number>): FileChange[] {
    const changes: FileChange[] = []
    for (const path of seen.keys()) {
      if (this.entries.has(path)) continue
      seen.delete(path)
      changes.push({ path, data: null, removed: true })
    }
    for (const [path, { data, version }] of this.entries) {
      if (seen.get(path) === version) continue
      seen.set(path, version)
      changes.push({ path, data: data === null ? null : bytesOf(data) })
    }
    return changes
  }
  /** Changes made by a program. */
  receive(changes: FileChange[], seen: Map<string, number>) {
    for (const { path, data, removed } of changes) {
      if (removed) {
        this.drop(path)
        seen.delete(path)
      } else {
        this.set(path, data)
        seen.set(path, this.clock)
      }
    }
    this.changed()
  }
}

export const projectFiles = new ProjectFiles()
export const useFileList = () => useSyncExternalStore(projectFiles.subscribe, projectFiles.getList)
export const useFolderList = () => useSyncExternalStore(projectFiles.subscribe, projectFiles.getFolders)
export const useFileText = (path: string) => useSyncExternalStore(projectFiles.subscribe, () => projectFiles.text(path))
