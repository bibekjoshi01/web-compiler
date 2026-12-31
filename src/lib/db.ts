/**
 * Browser storage. Everything is read into memory before the app starts, then written in
 * the background. IndexedDB holds far more than localStorage, which plots would fill.
 */
type StoreName = 'state' | 'files'
export type SaveState = 'saved' | 'saving' | 'failed'
const JOURNAL = 'tabflux:journal'

let db: IDBDatabase | null = null
export const loaded: Record<StoreName, Map<string, unknown>> = { state: new Map(), files: new Map() }
const pending = new Map<string, { store: StoreName; key: string; value: unknown }>()
const listeners = new Set<() => void>()
let state: SaveState = 'saved'
let timer = 0

const done = <T,>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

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

export async function openStorage() {
  try {
    const opening = indexedDB.open('tabflux', 1)
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore('state')
      opening.result.createObjectStore('files')
    }
    db = await done(opening)
    const read = db.transaction(['state', 'files'])
    for (const name of ['state', 'files'] as const) {
      const [keys, values] = await Promise.all([done(read.objectStore(name).getAllKeys()), done(read.objectStore(name).getAll())])
      keys.forEach((key, i) => loaded[name].set(String(key), values[i]))
    }
  } catch (error) {
    console.warn('Storage is unavailable', error)
    db = null
    state = 'failed'
  }
  // Edits made in the last moment before the page closed.
  try {
    const journal = JSON.parse(localStorage.getItem(JOURNAL) ?? '[]') as { store: StoreName; key: string; value: unknown }[]
    for (const { store, key, value } of journal) { loaded[store].set(key, value); save(store, key, value) }
    localStorage.removeItem(JOURNAL)
  } catch { /* storage unavailable */ }
  window.addEventListener('pagehide', () => {
    const items = [...pending.values()].filter((item) => !(item.value instanceof Uint8Array))
    try { if (items.length) localStorage.setItem(JOURNAL, JSON.stringify(items)) } catch { /* full */ }
    flush()
  })
}

/** `undefined` deletes the entry. */
export function save(store: StoreName, key: string, value: unknown) {
  pending.set(`${store}/${key}`, { store, key, value })
  if (state !== 'failed') setState('saving')
  timer ||= window.setTimeout(flush, 300)
}

function flush() {
  clearTimeout(timer)
  timer = 0
  if (!pending.size) return
  if (!db) return setState('failed')
  const items = [...pending.values()]
  pending.clear()
  try {
    const write = db.transaction(['state', 'files'], 'readwrite')
    for (const { store, key, value } of items) {
      if (value === undefined) write.objectStore(store).delete(key)
      else write.objectStore(store).put(value, key)
    }
    write.oncomplete = () => {
      if (!pending.size) setState('saved')
      try { localStorage.removeItem(JOURNAL) } catch { /* storage unavailable */ }
    }
    write.onabort = () => setState('failed')
  } catch {
    setState('failed')
  }
}
