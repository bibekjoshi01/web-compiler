import type { PyodideInterface } from 'pyodide'
import type { RunResult } from '../../types'

/** The learner's folder inside the interpreter. */
export const HOME = '/home/user'

/** Functions exported by harness/tabflux/__init__.py. All results are JSON. */
interface Harness {
  setup(): void
  run_script(code: string, name: string): string
  run_shell(line: string): string
  run_cell(code: string, count: number): string
  imports(code: string): string
  pip_requests(code: string): string
  prepare_requests(): void
}

/** Filled in once Python has started. */
export const runtime = {} as { py: PyodideInterface; harness: Harness }

export const parseResult = (json: string) => JSON.parse(json) as RunResult
