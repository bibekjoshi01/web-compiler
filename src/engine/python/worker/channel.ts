import {
  ACKED, CONTROL_SLOTS, INPUT_EOF, INPUT_LENGTH, INPUT_STATE, INPUT_WAITING, INTERRUPT, WAKE, type FromWorker,
} from '../protocol'

/** How far Python may run ahead of the screen before print() waits. */
const MAX_UNSEEN = 300

let control: Int32Array
let inputBytes: Uint8Array
let sent = 0

export function openChannel(shared: SharedArrayBuffer) {
  control = new Int32Array(shared, 0, CONTROL_SLOTS)
  inputBytes = new Uint8Array(shared, CONTROL_SLOTS * 4)
  return control
}

export const post = (message: FromWorker, transfer: Transferable[] = []) => self.postMessage(message, transfer)
export const interrupted = () => Atomics.load(control, INTERRUPT) !== 0
export const clearInterrupt = () => Atomics.store(control, INTERRUPT, 0)

/** Sleeps for `ms`. Returns true if Stop was pressed. */
export function pause(ms: number) {
  const until = performance.now() + ms
  for (;;) {
    const seen = Atomics.load(control, WAKE)
    if (interrupted()) return true
    const left = until - performance.now()
    if (left <= 0) return false
    Atomics.wait(control, WAKE, seen, Math.min(left, 1e8))
  }
}

/** Sends output, waiting if the page has fallen behind (for example in an endless print loop). */
export function send(message: FromWorker) {
  post(message)
  sent = (sent + 1) | 0
  for (;;) {
    const acked = Atomics.load(control, ACKED)
    if (((sent - acked) | 0) < MAX_UNSEEN || interrupted()) return
    Atomics.wait(control, ACKED, acked, 100)
  }
}

export const print = (name: 'stdout' | 'stderr', text: string) => send({ type: 'output', output: { output_type: 'stream', name, text } })

/** Waits for a line from the page. Undefined at end of input, false if stopped. */
export function readLine(): string | undefined | false {
  Atomics.store(control, INPUT_STATE, INPUT_WAITING)
  post({ type: 'input' })
  for (;;) {
    const seen = Atomics.load(control, WAKE)
    if (interrupted()) { clearInterrupt(); return false }
    const state = Atomics.load(control, INPUT_STATE)
    if (state === INPUT_EOF) return undefined
    if (state !== INPUT_WAITING) return new TextDecoder().decode(inputBytes.slice(0, Atomics.load(control, INPUT_LENGTH)))
    Atomics.wait(control, WAKE, seen)
  }
}
