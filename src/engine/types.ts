/**
 * The boundary between the UI and whatever executes code.
 * The UI only knows this interface, so the engine can change without touching any component.
 */

/** Output uses the Jupyter (nbformat 4) shape, shared by scripts and notebooks. */
export type MimeBundle = Record<string, unknown>
export type Output =
  | { output_type: 'stream'; name: 'stdout' | 'stderr'; text: string }
  | { output_type: 'display_data'; data: MimeBundle; metadata: object }
  | { output_type: 'execute_result'; data: MimeBundle; metadata: object; execution_count: number | null }
  | { output_type: 'error'; ename: string; evalue: string; traceback: string[] }

export interface RunRequest {
  code: string
  /**
   * `script`: a fresh Python, like `python main.py`.
   * `shell`: one line, sharing variables with the last script.
   * `cell`: a notebook cell, sharing variables with earlier cells.
   */
  mode: 'script' | 'shell' | 'cell'
  /** Script file name, shown in tracebacks. */
  name?: string
  /** Notebook execution number, shown in tracebacks. */
  count?: number
  onOutput: (output: Output) => void
  onClear: () => void
  /** Short progress text such as "Loading pandas…". Empty when done. */
  onProgress: (text: string) => void
  /** Called when the program reads input. Resolves with the line, or null for end of input. */
  requestInput: () => Promise<string | null>
  /** Aborted when the user presses Stop. */
  signal: AbortSignal
}

export interface RunResult {
  /** `more`: the shell needs further lines to complete a block. */
  status: 'ok' | 'error' | 'stopped' | 'more'
  /** What went wrong in plain words. Parts between backticks are code. */
  hint?: string
  /** Where the error is. `file` is a project file, or `Cell In[3]` in a notebook. */
  at?: { file: string; line: number }
  /** Python had to be shut down, so variables are gone. */
  lost?: boolean
  /** Time spent running the code, without loading Python or packages. */
  ms?: number
}

export type EngineState = 'idle' | 'loading' | 'ready' | 'failed'

export interface Runner {
  run(request: RunRequest): Promise<RunResult>
  /** Forget all variables. */
  restart(): void
  /** Start loading in the background. */
  warm(code?: string): void
  getState(): EngineState
  subscribe(listener: () => void): () => void
}
