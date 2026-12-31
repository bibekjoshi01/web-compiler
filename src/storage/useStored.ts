import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { StoreName } from './backend'
import { isUnsaved, loaded, save, saveFailed, subscribe } from './store'

/** State that survives a reload. Use `quiet` for layout and settings, which are not the learner's work. */
export function useStored<T>(key: string, initial: T, { quiet = false } = {}) {
  const [value, setValue] = useState<T>(() => (loaded.state.has(key) ? (loaded.state.get(key) as T) : initial))
  const last = useRef(value)
  useEffect(() => {
    if (value === last.current) return
    last.current = value
    save('state', key, value, quiet)
  }, [key, value, quiet])
  return [value, setValue] as const
}

export const useUnsaved = (store: StoreName, key: string) => useSyncExternalStore(subscribe, () => isUnsaved(store, key))
export const useSaveFailed = () => useSyncExternalStore(subscribe, saveFailed)
