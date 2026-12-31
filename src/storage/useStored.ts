import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getSaveState, loaded, save, subscribeSaveState } from './store'

/** State that survives a reload. Use `quiet` for layout, which is not work and should not show as "Saving…". */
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

export const useSaveState = () => useSyncExternalStore(subscribeSaveState, getSaveState)
