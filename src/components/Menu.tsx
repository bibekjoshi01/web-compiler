import { useEffect, useRef, useState, type ReactNode } from 'react'
import { EllipsisVertical, type LucideIcon } from 'lucide-react'

export type MenuEntry = '-' | {
  label: string
  icon?: LucideIcon
  shortcut?: string
  onSelect: () => void
  disabled?: boolean
}

interface MenuProps {
  label: string
  items: MenuEntry[]
  /** Visible trigger content. Defaults to a three-dot icon. */
  children?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onHover?: () => void
}

const enabledItems = (root: HTMLElement | null) =>
  [...(root?.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not(:disabled)') ?? [])]

export function Menu({ label, items, children, open: controlled, onOpenChange, onHover }: MenuProps) {
  const [own, setOwn] = useState(false)
  const open = controlled ?? own
  const setOpen = onOpenChange ?? setOwn
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = useRef(() => {})
  close.current = () => setOpen(false)

  useEffect(() => {
    if (!open) return
    enabledItems(root.current)[0]?.focus()
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close.current()
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return
    if (e.key === 'Escape') {
      e.stopPropagation()
      setOpen(false)
      trigger.current?.focus()
    } else if (e.key === 'Tab') {
      setOpen(false)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      e.stopPropagation()
      const all = enabledItems(root.current)
      const at = all.indexOf(document.activeElement as HTMLButtonElement)
      all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus()
    }
  }

  return (
    <div className="menu" ref={root} onKeyDown={onKeyDown}>
      <button ref={trigger} className={children ? 'menu-trigger' : 'icon-btn'} aria-label={children ? undefined : label}
        title={children ? undefined : label} aria-haspopup="menu" aria-expanded={open} onPointerEnter={onHover} onClick={() => setOpen(!open)}>
        {children ?? <EllipsisVertical size={17} />}
      </button>
      {open && (
        <div className="menu-list" role="menu" aria-label={label}>
          {items.map((item, i) => item === '-' ? <hr key={i} /> : (
            <button key={item.label} role="menuitem" disabled={item.disabled}
              onClick={() => { setOpen(false); trigger.current?.focus({ preventScroll: true }); item.onSelect() }}>
              {item.icon ? <item.icon size={16} /> : null}
              <span>{item.label}</span>
              {item.shortcut && <small>{item.shortcut}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function MenuBar({ menus }: { menus: { label: string; items: MenuEntry[] }[] }) {
  const [open, setOpen] = useState<number | null>(null)
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (step && open !== null) {
      e.preventDefault()
      setOpen((open + step + menus.length) % menus.length)
    }
  }
  return (
    <div className="menubar" onKeyDown={onKeyDown}>
      {menus.map((m, i) => (
        <Menu key={m.label} label={m.label} items={m.items} open={open === i} onOpenChange={(on) => setOpen(on ? i : null)}
          onHover={() => { if (open !== null) setOpen(i) }}>{m.label}</Menu>
      ))}
    </div>
  )
}
