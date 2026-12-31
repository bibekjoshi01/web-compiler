import { clearInterrupt, pause, readLine, send } from './channel'
import { syncFiles } from './files'

const decoders = { stdout: new TextDecoder(), stderr: new TextDecoder() }

/** What the Python harness can call, as the module `_tabflux_js`. */
export const host = {
  write(name: 'stdout' | 'stderr', data: Uint8Array) {
    const text = decoders[name].decode(data, { stream: true })
    if (text) send({ type: 'output', output: { output_type: 'stream', name, text } })
  },
  error(ename: string, evalue: string, text: string) {
    send({ type: 'output', output: { output_type: 'error', ename, evalue, traceback: text.split('\n') } })
  },
  display(data: string, metadata: string, count?: number) {
    const shared = { data: JSON.parse(data), metadata: JSON.parse(metadata) }
    send({ type: 'output', output: count == null
      ? { output_type: 'display_data', ...shared }
      : { output_type: 'execute_result', execution_count: count, ...shared } })
  },
  clear: () => send({ type: 'clear' }),
  read_line() {
    syncFiles()
    return readLine()
  },
  sleep(ms: number) {
    if (ms >= 200) syncFiles()
    if (!pause(ms)) return false
    clearInterrupt()
    return true
  },
}
