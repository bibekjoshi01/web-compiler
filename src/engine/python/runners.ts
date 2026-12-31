import type { EngineState, Runner, RunRequest, RunResult } from '../types'
import { Session } from './session'

const unsupported: RunResult = {
  status: 'error',
  hint: window.isSecureContext
    ? 'This page is missing the security headers Python needs. See "Deploy" in the README.'
    : 'Python needs a secure page, and this address starts with http://. Ask the person who shared it for an https:// address.',
}

abstract class BaseRunner implements Runner {
  private listeners = new Set<() => void>()
  private state: EngineState = 'idle'
  protected abstract compute(): EngineState
  abstract warm(code?: string): void
  abstract restart(): void
  protected abstract start(request: RunRequest): Promise<RunResult>

  protected update = () => {
    const next = crossOriginIsolated ? this.compute() : 'failed'
    if (next === this.state) return
    this.state = next
    this.listeners.forEach((listener) => listener())
  }
  getState = () => this.state
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  run(request: RunRequest) {
    if (!crossOriginIsolated) { this.update(); return Promise.resolve(unsupported) }
    return this.start(request)
  }
}

/**
 * Each script gets a brand new Python, as on a PC. A spare is loaded in advance so Run
 * starts at once. The finished one stays for the shell, which can inspect its variables.
 */
class ScriptRunner extends BaseRunner {
  private current: Session | null = null
  private spare: Session | null = null

  protected compute = () => {
    const session = this.current?.alive ? this.current : this.spare
    return session?.state ?? 'idle'
  }
  warm(code = '') {
    if (!crossOriginIsolated) return this.update()
    if (!this.spare?.alive) {
      this.spare = new Session(this.update)
      this.update()
      if (code) this.spare.prepare(code)
    }
  }
  private take() {
    this.warm()
    const session = this.spare!
    this.spare = null
    return session
  }
  restart() {
    this.current?.kill()
    this.current = null
    this.warm()
  }
  protected async start(request: RunRequest) {
    if (request.mode === 'script') {
      this.current?.kill()
      this.current = null
    }
    if (!this.current?.alive) this.current = this.take()
    this.update()
    const result = await this.current.exec(request)
    if (this.current?.state !== 'failed') this.warm(request.mode === 'script' ? request.code : '')
    return result
  }
}

/** One long-lived Python whose variables are shared by all cells. */
class NotebookRunner extends BaseRunner {
  private session: Session | null = null
  protected compute = () => this.session?.state ?? 'idle'

  warm() {
    if (crossOriginIsolated && !this.session?.alive) this.session = new Session(this.update)
    this.update()
  }
  restart() {
    this.session?.kill()
    this.warm()
  }
  protected async start(request: RunRequest) {
    this.warm()
    const result = await this.session!.exec(request)
    if (result.lost || (!this.session!.alive && this.session!.state !== 'failed')) this.warm()
    return result
  }
}

export const scriptRunner: Runner = new ScriptRunner()
export const notebookRunner: Runner = new NotebookRunner()
