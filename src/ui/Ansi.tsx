import { memo, type CSSProperties } from 'react'

/** Renders terminal colour codes such as \033[31m, which many tutorials use. */
export const Ansi = memo(function Ansi({ text }: { text: string }) {
  if (!text.includes('\x1b')) return <>{text.replaceAll('\r', '')}</>
  const parts = text.replaceAll('\r', '').replace(/\x1b\[[0-9;?]*[A-Za-ln-z]/g, '').split(/\x1b\[([\d;]*)m/)
  let style: CSSProperties = {}
  return <>{parts.map((part, i) => {
    if (i % 2) { style = apply(style, part); return null }
    return part && <span key={i} style={style}>{part}</span>
  })}</>
})

function apply(style: CSSProperties, codes: string): CSSProperties {
  let next = { ...style }
  const list = (codes || '0').split(';').map(Number)
  for (let i = 0; i < list.length; i++) {
    const code = list[i]
    if (code === 0) next = {}
    else if (code === 1) next.fontWeight = 700
    else if (code === 2) next.opacity = 0.7
    else if (code === 3) next.fontStyle = 'italic'
    else if (code === 4) next.textDecoration = 'underline'
    else if (code === 9) next.textDecoration = 'line-through'
    else if (code >= 30 && code <= 37) next.color = `var(--ansi-${code - 30})`
    else if (code >= 90 && code <= 97) next.color = `var(--ansi-${code - 90})`
    else if (code >= 40 && code <= 47) next.backgroundColor = `color-mix(in srgb, var(--ansi-${code - 40}) 30%, transparent)`
    else if (code >= 100 && code <= 107) next.backgroundColor = `color-mix(in srgb, var(--ansi-${code - 100}) 30%, transparent)`
    else if (code === 39) delete next.color
    else if (code === 49) delete next.backgroundColor
    else if ((code === 38 || code === 48) && list[i + 1] === 2) {
      next[code === 38 ? 'color' : 'backgroundColor'] = `rgb(${list.slice(i + 2, i + 5).join(' ')})`
      i += 4
    } else if ((code === 38 || code === 48) && list[i + 1] === 5) i += 2
  }
  return next
}
