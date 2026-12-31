/**
 * Where saved work lives. To store it on a server, implement this interface and pass it
 * to openStorage() in app/main.tsx. Nothing else needs to change.
 */
export interface StorageBackend {
  load(): Promise<Saved>
  /** Must start writing before it returns, because the page may be closing. */
  write(changes: Change[]): Promise<void>
}

/** `state`: settings and the notebook, as JSON values. `files`: the learner's files, by path. */
export type StoreName = 'state' | 'files'
export type Saved = Record<StoreName, Map<string, unknown>>
/** An `undefined` value deletes the entry. */
export interface Change { store: StoreName; key: string; value: unknown }
