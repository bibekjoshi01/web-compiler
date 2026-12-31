import { useEffect, useRef, useState } from 'react'
import { isDemo } from '../engine'

const PREFIX = isDemo ? 'tabflux:demo:' : 'tabflux:'
export type SaveState = 'saved' | 'saving' | 'failed'

/** State that survives a reload. Falls back to memory if storage is full or blocked. */
export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(PREFIX + key)
      return saved === null ? initial : (JSON.parse(saved) as T)
    } catch {
      return initial
    }
  })
  const [state, setState] = useState<SaveState>('saved')
  const first = useRef(value)
  useEffect(() => {
    if (value !== first.current) setState('saving')
    const save = () => {
      try {
        localStorage.setItem(PREFIX + key, JSON.stringify(value))
        setState('saved')
      } catch {
        setState('failed')
      }
    }
    const id = setTimeout(save, 400)
    window.addEventListener('pagehide', save)
    return () => {
      clearTimeout(id)
      window.removeEventListener('pagehide', save)
    }
  }, [key, value])
  return [value, setValue, state] as const
}
