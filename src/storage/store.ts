/** Reads everything into memory before the app starts, then writes changes in the background. */
import type { Change, Saved, StorageBackend, StoreName } from './backend'

const JOURNAL = 'tabflux:journal'

export let loaded: Saved = { state: new Map(), files: new Map() }
/** Until openStorage() is called, nothing is kept. */
let backend: StorageBackend = { load: async () => loaded, write: async () => {} }
let available = true
/** Waiting for the next write. */
const pending = new Map<string, Change>()
/** Not known to be stored yet: waiting, being written, or failed. */
const unsaved = new Map<string, Change>()
let failed = false

let timer = 0
let waitingSince = 0
const PAUSE = 500 // Write once typing pauses…
const LONGEST = 2000 // …or after this long.

const listeners = new Set<() => void>()
const changed = () => listeners.forEach((listener) => listener())
export const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export const isUnsaved = (store: StoreName, key: string) => unsaved.has(`${store}/${key}`)
export const saveFailed = () => failed

/** Work that must reach save() before the page closes. */
export const beforeClose = new Set<() => void>()

export async function openStorage(use: StorageBackend) {
  backend = use
  try {
    loaded = await backend.load()
  } catch (error) {
    console.warn('Storage is unavailable', error)
    available = false
    failed = true
  }
  restoreJournal()
  window.addEventListener('pagehide', () => {
    beforeClose.forEach((finish) => finish())
    writeJournal()
    flush()
  })
}

/** `undefined` deletes the entry. `quiet` is for layout and settings, which never count as unsaved work. */
export function save(store: StoreName, key: string, value: unknown, quiet = false) {
  const id = `${store}/${key}`, change = { store, key, value }
  if (!pending.size) waitingSince = Date.now()
  pending.set(id, change)
  if (!quiet) unsaved.set(id, change)
  clearTimeout(timer)
  timer = window.setTimeout(flush, Math.min(PAUSE, Math.max(0, waitingSince + LONGEST - Date.now())))
  changed()
}

function flush() {
  clearTimeout(timer)
  if (!pending.size || !available) return
  const changes = [...pending]
  pending.clear()
  backend.write(changes.map(([, change]) => change)).then(() => {
    // An entry edited again in the meantime is still unsaved.
    for (const [id, change] of changes) if (unsaved.get(id) === change) unsaved.delete(id)
    if (!unsaved.size) failed = false
    clearJournal()
    changed()
  }, () => {
    failed = true
    changed()
  })
}

// The journal keeps edits made in the last moment before the page closed, when a
// background write may not finish in time.

function writeJournal() {
  const changes = [...pending.values()].filter((change) => !(change.value instanceof Uint8Array))
  try { if (changes.length) localStorage.setItem(JOURNAL, JSON.stringify(changes)) } catch { /* full */ }
}
function clearJournal() {
  try { localStorage.removeItem(JOURNAL) } catch { /* storage unavailable */ }
}
function restoreJournal() {
  try {
    const changes = JSON.parse(localStorage.getItem(JOURNAL) ?? '[]') as Change[]
    for (const { store, key, value } of changes) {
      if (value === undefined) loaded[store].delete(key)
      else loaded[store].set(key, value)
      save(store, key, value)
    }
  } catch { /* storage unavailable */ }
  clearJournal()
}
