import type { Change, Saved, StorageBackend } from './backend'

const STORES = ['state', 'files'] as const

const done = <T,>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

/** Saves in this browser. Holds far more than localStorage, which charts would fill. */
export class IndexedDbBackend implements StorageBackend {
  private db: IDBDatabase | null = null

  async load() {
    const opening = indexedDB.open('tabflux', 1)
    opening.onupgradeneeded = () => STORES.forEach((name) => opening.result.createObjectStore(name))
    this.db = await done(opening)
    const saved: Saved = { state: new Map(), files: new Map() }
    const read = this.db.transaction(STORES)
    for (const name of STORES) {
      const [keys, values] = await Promise.all([done(read.objectStore(name).getAllKeys()), done(read.objectStore(name).getAll())])
      keys.forEach((key, i) => saved[name].set(String(key), values[i]))
    }
    return saved
  }

  write(changes: Change[]) {
    return new Promise<void>((resolve, reject) => {
      if (!this.db) throw new Error('Storage is unavailable')
      const write = this.db.transaction(STORES, 'readwrite')
      for (const { store, key, value } of changes) {
        if (value === undefined) write.objectStore(store).delete(key)
        else write.objectStore(store).put(value, key)
      }
      write.oncomplete = () => resolve()
      write.onabort = () => reject(write.error)
    })
  }
}
