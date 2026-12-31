import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getSaveState, loaded, save, subscribeSaveState } from './db'

export type { SaveState } from './db'

/** State that survives a reload. */
export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => (loaded.state.has(key) ? (loaded.state.get(key) as T) : initial))
  const last = useRef(value)
  useEffect(() => {
    if (value === last.current) return
    last.current = value
    save('state', key, value)
  }, [key, value])
  return [value, setValue] as const
}

export const useSaveState = () => useSyncExternalStore(subscribeSaveState, getSaveState)
