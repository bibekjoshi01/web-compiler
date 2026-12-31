import { useRef, type ReactNode } from 'react'

const clamp = (n: number) => Math.min(80, Math.max(20, n))

interface Props {
  left: ReactNode
  right: ReactNode
  /** Width of the left side, in percent. */
  size: number
  onResize: (size: number) => void
}

export function SplitPane({ left, right, size, onResize }: Props) {
  const root = useRef<HTMLDivElement>(null)

  const onPointerMove = (e: React.PointerEvent) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const box = root.current!.getBoundingClientRect()
    onResize(clamp(((e.clientX - box.left) / box.width) * 100))
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -2, ArrowRight: 2 }[e.key]
    if (step) { e.preventDefault(); onResize(clamp(size + step)) }
  }

  return (
    <div className="split" ref={root} style={{ '--split': `${size}%` } as React.CSSProperties}>
      {left}
      <div className="divider" role="separator" aria-orientation="vertical" aria-label="Resize panels" tabIndex={0}
        aria-valuenow={Math.round(size)} aria-valuemin={20} aria-valuemax={80} title="Drag to resize, double-click to reset"
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={onPointerMove} onDoubleClick={() => onResize(52)} onKeyDown={onKeyDown}>
        <span />
      </div>
      {right}
    </div>
  )
}
