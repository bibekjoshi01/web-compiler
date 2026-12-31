import { useSyncExternalStore } from 'react'
import { loaded, save } from './store'

/** `data` is null for a folder. */
export interface FileChange { path: string; data: Uint8Array | null; removed?: boolean }

interface Entry {
  /** Text while it is being edited, bytes when written by Python, null for a folder. */
  data: string | Uint8Array | null
  version: number
}
export interface FileInfo { path: string; size: number }

const encoder = new TextEncoder()
const bytesOf = (data: string | Uint8Array) => (typeof data === 'string' ? encoder.encode(data) : data)

/** The learner's folder. Scripts, the shell and notebooks all see the same files. */
class ProjectFiles {
  private entries = new Map<string, Entry>()
  private clock = 0
  private listeners = new Set<() => void>()
  private list: FileInfo[] = []

  load() {
    for (const [path, data] of loaded.files) this.entries.set(path, { data: data as Entry['data'], version: ++this.clock })
    this.changed()
  }

  private changed() {
    this.list = [...this.entries]
      .filter(([, e]) => e.data !== null)
      .map(([path, e]) => ({ path, size: typeof e.data === 'string' ? encoder.encode(e.data).length : e.data!.length }))
      .sort((a, b) => a.path.localeCompare(b.path))
    this.listeners.forEach((listener) => listener())
  }
  private set(path: string, data: Entry['data']) {
    this.entries.set(path, { data, version: ++this.clock })
    save('files', path, data)
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  getList = () => this.list

  has(path: string) { return this.entries.has(path) }
  bytes(path: string) {
    const data = this.entries.get(path)?.data
    return data == null ? null : bytesOf(data)
  }
  /** Null when the file is missing or is not text. */
  text(path: string): string | null {
    const entry = this.entries.get(path)
    if (!entry || entry.data === null) return null
    if (typeof entry.data === 'string') return entry.data
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(entry.data)
      return text.includes('\0') ? null : text
    } catch {
      return null
    }
  }

  write(path: string, data: string | Uint8Array) { this.set(path, data); this.changed() }
  remove(path: string) {
    this.entries.delete(path)
    save('files', path, undefined)
    this.changed()
  }
  rename(from: string, to: string) {
    const entry = this.entries.get(from)
    if (!entry || from === to) return
    this.entries.delete(from)
    save('files', from, undefined)
    this.set(to, entry.data)
    this.changed()
  }
  /** `name`, or `name2`, `name3`… if it is taken. */
  freeName(name: string) {
    const dot = name.lastIndexOf('.')
    const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']
    for (let n = 1; ; n++) {
      const candidate = n === 1 ? name : `${stem}${n}${extension}`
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
        this.entries.delete(path)
        seen.delete(path)
        save('files', path, undefined)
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
export const useFileText = (path: string) => useSyncExternalStore(projectFiles.subscribe, () => projectFiles.text(path))
