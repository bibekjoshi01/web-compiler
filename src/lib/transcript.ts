/** Text shown per stream before the oldest part is dropped. */
const LIMIT = 200_000
const DROPPED = '… earlier output hidden …\n'

/** Appends terminal text, honouring \r and backspace, so progress bars redraw in place. */
export function mergeStream(before: string, added: string) {
  let text = before
  if (/[\r\b]/.test(added)) {
    const lineStart = text.lastIndexOf('\n') + 1
    const head = text.slice(0, lineStart)
    const lines = (text.slice(lineStart) + added).replace(/\r+\n/g, '\n').split('\n')
    text = head + lines.map(settle).join('\n')
  } else text += added
  return text.length > LIMIT * 1.25 ? trim(text) : text
}

function settle(line: string) {
  while (/[^\x08\r]\x08/.test(line)) line = line.replace(/[^\x08\r]\x08/g, '')
  line = line.replaceAll('\x08', '')
  if (!line.includes('\r')) return line
  // A trailing \r waits for the next write, which then replaces this line.
  const waiting = line.endsWith('\r')
  const parts = (waiting ? line.slice(0, -1) : line).split('\r')
  const shown = parts.reduce((old, next) => next + old.slice(next.length))
  return waiting ? shown + '\r' : shown
}

function trim(text: string) {
  const from = text.indexOf('\n', text.length - LIMIT) + 1
  return DROPPED + text.slice(from || text.length - LIMIT)
}

export type Line =
  | { kind: 'stdout' | 'stderr' | 'stdin' | 'note' | 'prompt'; text: string }
  | { kind: 'image'; src: string; alt: string; width?: number }
  /** Explains an error. `at` is the line it is about. */
  | { kind: 'hint'; text: string; at?: { file: string; line: number } }

/** Adds to a terminal transcript. Older chunks stay untouched, so React only redraws the last. */
export function append(lines: Line[], next: Line): Line[] {
  if (next.kind === 'image' || next.kind === 'hint') return [...lines, next]
  const last = lines.at(-1)
  let result: Line[]
  if (last && last.kind !== 'image' && last.kind !== 'hint' && last.kind === next.kind && (last.text.length < 8000 || !last.text.endsWith('\n')))
    result = [...lines.slice(0, -1), { kind: last.kind, text: mergeStream(last.text, next.text) }]
  else result = [...lines, { kind: next.kind, text: mergeStream('', next.text) }]
  let size = result.reduce((n, l) => n + (l.kind === 'image' ? 0 : l.text.length), 0)
  if (size <= LIMIT * 1.25) return result
  while (size > LIMIT && result.length > 1) {
    const [first] = result
    size -= first.kind === 'image' ? 0 : first.text.length
    result = result.slice(1)
  }
  return [{ kind: 'note', text: DROPPED }, ...result.filter((l) => !(l.kind === 'note' && l.text === DROPPED))]
}
