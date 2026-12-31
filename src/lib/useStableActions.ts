import { useRef, useState } from 'react'

/**
 * Returns functions that never change identity but always call the latest version,
 * so memoised children do not re-render when the parent's state changes.
 */
export function useStableActions<T extends object>(actions: T): T {
  const latest = useRef(actions)
  latest.current = actions
  const [stable] = useState(() => Object.fromEntries(
    Object.keys(actions).map((key) => [key, (...args: unknown[]) =>
      (latest.current[key as keyof T] as (...args: unknown[]) => unknown)(...args)]),
  ) as T)
  return stable
}
