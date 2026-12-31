/**
 * The boundary between the UI and whatever executes code.
 * The UI only knows this interface, so the engine can be Pyodide in a worker,
 * a remote server, or both, without touching any component.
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
  /** `script` starts fresh each time; `cell` shares state with earlier cells. */
  mode: 'script' | 'cell'
  onOutput: (output: Output) => void
  /** Called when the program reaches input(). Resolves with the typed line. */
  requestInput: (prompt: string) => Promise<string>
  /** Aborted when the user presses Stop. */
  signal: AbortSignal
}

export type RunResult =
  | { status: 'ok' | 'error' | 'stopped' }
  | { status: 'unavailable'; message: string }

export interface Runner {
  /** False while no engine is connected. */
  readonly available: boolean
  /** Forget all variables from earlier cells. */
  restart(): Promise<void>
  run(request: RunRequest): Promise<RunResult>
}
