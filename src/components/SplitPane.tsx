import { useRef, type ReactNode } from 'react'
import { useStored } from '@/storage/useStored'

const clamp = (n: number) => Math.min(80, Math.max(20, n))

export function SplitPane({ left, right }: { left: ReactNode; right: ReactNode }) {
  const [size, setSize] = useStored('split', 52)
  const root = useRef<HTMLDivElement>(null)

  const onPointerMove = (e: React.PointerEvent) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const box = root.current!.getBoundingClientRect()
    setSize(clamp(((e.clientX - box.left) / box.width) * 100))
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -2, ArrowRight: 2 }[e.key]
    if (step) { e.preventDefault(); setSize(clamp(size + step)) }
  }

  return (
    <div className="split" ref={root} style={{ '--split': `${size}%` } as React.CSSProperties}>
      {left}
      <div className="divider" role="separator" aria-orientation="vertical" aria-label="Resize panels" tabIndex={0}
        aria-valuenow={Math.round(size)} aria-valuemin={20} aria-valuemax={80} title="Drag to resize, double-click to reset"
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={onPointerMove} onDoubleClick={() => setSize(52)} onKeyDown={onKeyDown}>
        <span />
      </div>
      {right}
    </div>
  )
}
