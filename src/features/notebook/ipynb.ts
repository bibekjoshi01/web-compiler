import type { Output } from '@/engine'

export interface Cell {
  id: string
  type: 'code' | 'markdown' | 'raw'
  source: string
  outputs: Output[]
  count: number | null
  /** Fields we do not use but must keep when saving, e.g. metadata and attachments. */
  extra: Record<string, unknown>
}
export interface Notebook {
  cells: Cell[]
  metadata: Record<string, unknown>
}

export const newCell = (type: Cell['type'], source = '', outputs: Output[] = [], count: number | null = null): Cell => ({
  id: Math.random().toString(36).slice(2, 10), type, source, outputs, count, extra: {},
})

export const highestCount = (book: Notebook) => Math.max(0, ...book.cells.map((c) => c.count ?? 0))

/** nbformat stores long text either as a string or as a list of lines. */
export const joinText = (value: unknown) => (Array.isArray(value) ? value.join('') : String(value ?? ''))

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function parseOutput(raw: unknown): Output[] {
  if (!isObject(raw)) return []
  const metadata = isObject(raw.metadata) ? raw.metadata : {}
  const data = isObject(raw.data) ? raw.data : {}
  switch (raw.output_type) {
    case 'stream':
      return [{ output_type: 'stream', name: raw.name === 'stderr' ? 'stderr' : 'stdout', text: joinText(raw.text) }]
    case 'display_data':
      return [{ output_type: 'display_data', data, metadata }]
    case 'execute_result':
      return [{ output_type: 'execute_result', data, metadata, execution_count: typeof raw.execution_count === 'number' ? raw.execution_count : null }]
    case 'error':
      return [{ output_type: 'error', ename: String(raw.ename ?? ''), evalue: String(raw.evalue ?? ''),
        traceback: Array.isArray(raw.traceback) ? raw.traceback.map(String) : [] }]
    default:
      return []
  }
}

export const blankNotebook = (): Notebook => ({ metadata: {}, cells: [newCell('code')] })

/** `name` is for the error message. An empty file is a new notebook. */
export function parseNotebook(name: string, text: string): Notebook {
  if (!text.trim()) return blankNotebook()
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error(`${name} is not a valid notebook file.`)
  }
  if (!isObject(raw) || !Array.isArray(raw.cells)) throw new Error(`${name} is not a notebook we can open (version 4 is needed).`)
  const seen = new Set<string>()
  const cells = raw.cells.filter(isObject).map((c): Cell => {
    const { id, cell_type, source, outputs, execution_count, ...extra } = c
    const type = cell_type === 'markdown' || cell_type === 'raw' ? cell_type : 'code'
    const cell = newCell(type, joinText(source))
    if (typeof id === 'string' && !seen.has(id)) cell.id = id
    seen.add(cell.id)
    return {
      ...cell,
      extra,
      outputs: Array.isArray(outputs) ? outputs.flatMap(parseOutput) : [],
      count: typeof execution_count === 'number' ? execution_count : null,
    }
  })
  return { cells, metadata: isObject(raw.metadata) ? raw.metadata : {} }
}

const lines = (text: string) => text.match(/[^\n]*\n|[^\n]+$/g) ?? []

export function serializeNotebook({ cells, metadata }: Notebook) {
  return JSON.stringify({
    cells: cells.map((c) => ({
      metadata: {},
      ...c.extra,
      cell_type: c.type,
      id: c.id,
      source: lines(c.source),
      ...(c.type === 'code' && {
        execution_count: c.count,
        outputs: c.outputs.map((o) => (o.output_type === 'stream' ? { ...o, text: lines(o.text) } : o)),
      }),
    })),
    metadata: {
      kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
      language_info: { name: 'python' },
      ...metadata,
    },
    nbformat: 4,
    nbformat_minor: 5,
  }, null, 1) + '\n'
}
