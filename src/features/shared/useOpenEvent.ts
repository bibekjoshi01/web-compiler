import { useEffect, useState } from 'react'

/** Lets any screen open a dialog that is rendered once, in App. */
export function useOpenEvent(name: string) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(name, show)
    return () => window.removeEventListener(name, show)
  }, [name])
  return [open, () => setOpen(false)] as const
}
