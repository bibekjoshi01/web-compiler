/** Reads everything into memory before the app starts, then writes changes in the background. */
import type { Change, Saved, StorageBackend, StoreName } from './backend'

export type SaveState = 'saved' | 'saving' | 'failed'
const JOURNAL = 'tabflux:journal'

export let loaded: Saved = { state: new Map(), files: new Map() }
/** Until openStorage() is called, nothing is kept. */
let backend: StorageBackend = { load: async () => loaded, write: async () => {} }
let available = true
const pending = new Map<string, Change>()

let state: SaveState = 'saved'
let timer = 0
const listeners = new Set<() => void>()

function setState(next: SaveState) {
  if (next === state) return
  state = next
  listeners.forEach((listener) => listener())
}
export const getSaveState = () => state
export const subscribeSaveState = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export async function openStorage(use: StorageBackend) {
  backend = use
  try {
    loaded = await backend.load()
  } catch (error) {
    console.warn('Storage is unavailable', error)
    available = false
    state = 'failed'
  }
  restoreJournal()
  window.addEventListener('pagehide', () => {
    writeJournal()
    flush()
  })
}

/** `undefined` deletes the entry. `quiet` leaves the save status alone. */
export function save(store: StoreName, key: string, value: unknown, quiet = false) {
  pending.set(`${store}/${key}`, { store, key, value })
  if (!quiet && state !== 'failed') setState('saving')
  timer ||= window.setTimeout(flush, 300)
}

function flush() {
  clearTimeout(timer)
  timer = 0
  if (!pending.size) return
  if (!available) return setState('failed')
  const changes = [...pending.values()]
  pending.clear()
  backend.write(changes).then(() => {
    if (!pending.size) setState('saved')
    clearJournal()
  }, () => setState('failed'))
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
