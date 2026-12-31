import { projectFiles } from '@/storage/projectFiles'
import {
  ACKED, CONTROL_SLOTS, INPUT_BYTES, INPUT_EOF, INPUT_LENGTH, INPUT_READY, INPUT_STATE, INTERRUPT, WAKE,
  type FromWorker, type ToWorker,
} from './protocol'
import type { EngineState, Output, RunRequest, RunResult } from '../types'

/** How long Python gets to react to Stop before it is shut down. */
const STOP_GRACE = { script: 1500, shell: 2500, cell: 4000 }
const PACKAGES_KEY = 'tabflux:packages'

function savedPackages(): string[] {
  try { return JSON.parse(localStorage.getItem(PACKAGES_KEY) ?? '[]') } catch { return [] }
}

type Stream = Extract<Output, { output_type: 'stream' }>

/** One Python interpreter in its own worker. */
export class Session {
  state: EngineState = 'loading'
  error = ''
  private worker: Worker
  private control: Int32Array
  private inputBytes: Uint8Array
  private seen = new Map<string, number>()
  private events: FromWorker[] = []
  private timer = 0
  private request: RunRequest | null = null
  private finish: ((result: RunResult) => void) | null = null
  private dead = false

  constructor(private onState: () => void) {
    const shared = new SharedArrayBuffer(CONTROL_SLOTS * 4 + INPUT_BYTES)
    this.control = new Int32Array(shared, 0, CONTROL_SLOTS)
    this.inputBytes = new Uint8Array(shared, CONTROL_SLOTS * 4)
    this.worker = new Worker(new URL('./worker/index.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = ({ data }: MessageEvent<FromWorker>) => this.receive(data)
    this.worker.onerror = (event) => {
      event.preventDefault()
      if (this.state === 'loading') this.fail(event.message || 'The Python files could not be loaded.')
      else this.crash('Python stopped unexpectedly, often because it ran out of memory. Python has been restarted.')
    }
    this.post({ type: 'start', base: new URL(import.meta.env.BASE_URL, location.href).href, shared, packages: savedPackages() })
  }

  get alive() { return !this.dead }

  private post(message: ToWorker) { this.worker.postMessage(message) }

  /** Downloads packages the code imports, so that Run is instant. */
  prepare(code: string) { this.post({ type: 'prepare', code }) }

  exec(request: RunRequest): Promise<RunResult> {
    if (this.dead) return Promise.resolve({ status: 'error', hint: this.error || 'Python is not running.' })
    return new Promise((resolve) => {
      this.request = request
      const stop = () => this.stop(request.mode)
      this.finish = (result) => {
        request.signal.removeEventListener('abort', stop)
        request.onProgress('')
        this.finish = this.request = null
        resolve(result)
      }
      Atomics.store(this.control, INTERRUPT, 0)
      if (request.signal.aborted) return this.finish({ status: 'stopped' })
      request.signal.addEventListener('abort', stop)
      this.post({
        type: 'exec', mode: request.mode, code: request.code, name: request.name ?? 'main.py', count: request.count ?? 0,
        files: projectFiles.changesSince(this.seen),
        packages: savedPackages(), // Some may have been installed since this Python started.
      })
    })
  }

  private stop(mode: RunRequest['mode']) {
    if (this.state === 'loading') {
      // Nothing has run yet, so there is nothing to interrupt.
      return this.kill()
    }
    Atomics.store(this.control, INTERRUPT, 2)
    this.wake()
    const { finish } = this
    setTimeout(() => {
      if (!finish || this.finish !== finish) return
      this.flush()
      this.kill('idle', { status: 'stopped', lost: true })
    }, STOP_GRACE[mode])
  }

  private wake() {
    Atomics.add(this.control, WAKE, 1)
    Atomics.notify(this.control, WAKE)
  }

  /** Output is shown in batches, and acknowledged so that Python never floods the page. */
  private receive(message: FromWorker) {
    this.events.push(message)
    if (message.type === 'output' || message.type === 'clear') this.timer ||= window.setTimeout(() => this.flush(), 30)
    else this.flush()
  }

  private flush() {
    clearTimeout(this.timer)
    this.timer = 0
    const events = this.events
    this.events = []
    let shown = 0
    let stream = null as Stream | null
    const release = () => {
      if (stream) this.request?.onOutput(stream)
      stream = null
    }
    for (const event of events) {
      if (event.type === 'output') {
        shown++
        const { output } = event
        if (output.output_type !== 'stream') { release(); this.request?.onOutput(output); continue }
        const last: Stream | null = stream
        if (last?.name === output.name) stream = { ...output, text: last.text + output.text }
        else { release(); stream = output }
        continue
      }
      release()
      if (event.type === 'clear') { shown++; this.request?.onClear() }
      else this.handle(event)
    }
    release()
    if (shown) {
      // After the browser has had a chance to draw.
      setTimeout(() => {
        Atomics.add(this.control, ACKED, shown)
        Atomics.notify(this.control, ACKED)
      })
    }
  }

  private handle(event: Exclude<FromWorker, { type: 'output' | 'clear' }>) {
    switch (event.type) {
      case 'ready': this.state = 'ready'; return this.onState()
      case 'failed': return this.fail(event.message)
      case 'progress': return this.request?.onProgress(event.text)
      case 'input': return void this.answer()
      case 'files': return projectFiles.receive(event.changes, this.seen)
      case 'installed':
        try { localStorage.setItem(PACKAGES_KEY, JSON.stringify([...new Set([...savedPackages(), ...event.packages])])) } catch { /* storage unavailable */ }
        return
      case 'crashed': return this.crash(event.hint)
      case 'done': return this.finish?.(event.result)
    }
  }

  private async answer() {
    const line = await this.request?.requestInput().catch(() => undefined)
    if (line === undefined) return // Stopped while waiting.
    if (line === null) Atomics.store(this.control, INPUT_STATE, INPUT_EOF)
    else {
      let bytes = new TextEncoder().encode(line + '\n')
      if (bytes.length > INPUT_BYTES) bytes = bytes.slice(0, INPUT_BYTES)
      this.inputBytes.set(bytes)
      Atomics.store(this.control, INPUT_LENGTH, bytes.length)
      Atomics.store(this.control, INPUT_STATE, INPUT_READY)
    }
    this.wake()
  }

  private fail(message: string) {
    this.error = `Python could not start. Check your connection and reload the page. (${message})`
    this.kill('failed', { status: 'error', hint: this.error })
  }

  private crash(hint: string) {
    this.flush()
    this.kill('idle', { status: 'error', hint, lost: true })
  }

  /** Ends Python for good, and tells whoever is waiting for a result. */
  kill(state: EngineState = 'idle', result: RunResult = { status: 'stopped' }) {
    if (this.dead) return
    this.dead = true
    this.state = state
    clearTimeout(this.timer)
    this.worker.terminate()
    this.onState()
    this.finish?.(result)
  }
}
