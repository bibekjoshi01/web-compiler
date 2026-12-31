import { useMemo } from 'react'
import DOMPurify from 'dompurify'
import type { Output } from '../engine/runner'
import { joinText } from './ipynb'

// Notebook files come from anywhere: strip scripts, page-wide styles and forms.
export const clean = (html: string) =>
  DOMPurify.sanitize(html, { FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'], FORBID_ATTR: ['style', 'class', 'id'] })

const stripAnsi = (text: string) => text.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')

export function OutputView({ output }: { output: Output }) {
  const html = 'data' in output && output.data['text/html'] ? joinText(output.data['text/html']) : ''
  const safe = useMemo(() => (html ? clean(html) : ''), [html])

  if (output.output_type === 'stream') return <pre className={`t-${output.name}`}>{stripAnsi(output.text)}</pre>
  if (output.output_type === 'error')
    return <pre className="out-error">{stripAnsi(output.traceback.join('\n')) || `${output.ename}: ${output.evalue}`}</pre>

  const alt = joinText(output.data['text/plain']) || 'Chart output'
  for (const type of ['image/png', 'image/jpeg', 'image/svg+xml']) {
    if (!output.data[type]) continue
    const body = joinText(output.data[type])
    // As an <img>, SVG cannot run scripts.
    const src = type === 'image/svg+xml' ? `data:${type},${encodeURIComponent(body)}` : `data:${type};base64,${body.replace(/\s/g, '')}`
    return <img src={src} alt={alt} />
  }
  if (safe) return <div className="out-html" dangerouslySetInnerHTML={{ __html: safe }} />
  return <pre>{joinText(output.data['text/plain'])}</pre>
}
