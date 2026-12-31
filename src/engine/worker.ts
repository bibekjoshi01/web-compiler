/// <reference lib="webworker" />
import type { PyodideInterface } from 'pyodide'
import {
  ACKED, INPUT_EOF, INPUT_LENGTH, INPUT_STATE, INPUT_WAITING, INTERRUPT, WAKE, CONTROL_SLOTS,
  type FromWorker, type ToWorker,
} from './protocol'
import type { FileChange } from '@/storage/projectFiles'
import type { RunResult } from './runner'
import harnessSource from './tabflux.py?raw'

declare const __PYODIDE_PATH__: string
const HOME = '/home/user'
const HARNESS = '/lib/tabflux/tabflux.py'
const MB = 1024 * 1024
const MEMORY_LIMIT = 1024 * MB
const DISK_LIMIT = 100 * MB
/** How far Python may run ahead of the screen before print() waits. */
const MAX_UNSEEN = 300

let py: PyodideInterface
let harness: any
let control: Int32Array
let inputBytes: Uint8Array
let sent = 0

const post = (message: FromWorker, transfer: Transferable[] = []) => self.postMessage(message, transfer)
const interrupted = () => Atomics.load(control, INTERRUPT) !== 0
const clearInterrupt = () => Atomics.store(control, INTERRUPT, 0)

// Python then raises MemoryError, instead of taking all of the computer's memory.
const grow = WebAssembly.Memory.prototype.grow
WebAssembly.Memory.prototype.grow = function (pages) {
  if (this.buffer.byteLength + pages * 65536 > MEMORY_LIMIT) throw new RangeError('Memory limit reached')
  return grow.call(this, pages)
}

/** Sleeps for `ms`. Returns true if Stop was pressed. */
function pause(ms: number) {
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
function send(message: FromWorker) {
  post(message)
  sent = (sent + 1) | 0
  for (;;) {
    const acked = Atomics.load(control, ACKED)
    if (((sent - acked) | 0) < MAX_UNSEEN || interrupted()) return
    Atomics.wait(control, ACKED, acked, 100)
  }
}

const decoders = { stdout: new TextDecoder(), stderr: new TextDecoder() }

const host = {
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
  /** A line of text, undefined (None) at end of input, or false if stopped. */
  read_line(): string | undefined | false {
    syncFiles()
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
  },
  sleep(ms: number) {
    if (ms >= 200) syncFiles()
    if (!pause(ms)) return false
    clearInterrupt()
    return true
  },
}

// ---------------------------------------------------------------------- files

const known = new Map<string, string>() // Path to a stamp of the version the page has.

function walk(folder: string, visit: (path: string, stat: any, isFolder: boolean) => void) {
  for (const name of py.FS.readdir(folder) as string[]) {
    if (name === '.' || name === '..' || name === '__pycache__') continue
    const path = `${folder}/${name}`
    const stat = py.FS.lstat(path)
    if (py.FS.isDir(stat.mode)) { visit(path, stat, true); walk(path, visit) }
    else if (py.FS.isFile(stat.mode)) visit(path, stat, false)
  }
}
const stampOf = (stat: any, isFolder: boolean) => (isFolder ? 'folder' : `${stat.size}:${+stat.mtime}`)

/** Tells the page about files the program created, changed or deleted. */
function syncFiles() {
  try {
    const changes: FileChange[] = []
    const seen = new Set<string>()
    walk(HOME, (full, stat, isFolder) => {
      const path = full.slice(HOME.length + 1)
      seen.add(path)
      const stamp = stampOf(stat, isFolder)
      if (known.get(path) === stamp) return
      known.set(path, stamp)
      changes.push({ path, data: isFolder ? null : py.FS.readFile(full).slice() })
    })
    for (const path of known.keys()) {
      if (seen.has(path)) continue
      known.delete(path)
      changes.push({ path, data: null, removed: true })
    }
    if (changes.length) post({ type: 'files', changes }, changes.flatMap((c) => (c.data ? [c.data.buffer as ArrayBuffer] : [])))
  } catch (error) {
    console.warn('Could not sync files', error)
  }
}

function applyFiles(changes: FileChange[]) {
  // Remove the deepest paths first, and create folders before their contents.
  for (const { path } of changes.filter((c) => c.removed).sort((a, b) => b.path.length - a.path.length)) {
    const full = `${HOME}/${path}`
    known.delete(path)
    try {
      if (py.FS.isDir(py.FS.stat(full).mode)) py.FS.rmdir(full)
      else py.FS.unlink(full)
    } catch { /* already gone */ }
  }
  for (const { path, data } of changes.filter((c) => !c.removed).sort((a, b) => a.path.length - b.path.length)) {
    const full = `${HOME}/${path}`
    try {
      py.FS.mkdirTree(data ? full.slice(0, full.lastIndexOf('/')) : full)
      if (data) py.FS.writeFile(full, data)
      known.set(path, stampOf(py.FS.stat(full), !data))
    } catch (error) {
      console.warn(`Could not write ${path}`, error)
    }
  }
}

/** Makes a full disk raise OSError in Python instead of crashing the tab. */
function limitDisk() {
  const probe = '/tmp/.probe'
  py.FS.writeFile(probe, 'x')
  const ops = py.FS.lookupPath(probe, {}).node.stream_ops
  py.FS.unlink(probe)
  const write = ops.write
  let used = 0
  ops.write = (stream: any, buffer: any, offset: number, length: number, position: number, canOwn: boolean) => {
    const before = stream.node.usedBytes ?? 0
    const growth = Math.max(0, (position ?? 0) + length - before)
    if (growth && used + growth > DISK_LIMIT) {
      used = 0
      for (const folder of [HOME, '/tmp']) walk(folder, (_, stat, isFolder) => { if (!isFolder) used += stat.size })
      if (used + growth > DISK_LIMIT) throw new py.FS.ErrnoError(py.ERRNO_CODES.ENOSPC)
    }
    used += growth
    return write(stream, buffer, offset, length, position, canOwn)
  }
}

// ------------------------------------------------------------------- packages

const packageOf = new Map<string, string>() // Import name to package name.

async function loadImports(code: string) {
  const wanted = new Set<string>()
  for (const name of JSON.parse(harness.imports(code)) as string[]) {
    const found = packageOf.get(name) ?? packageOf.get(name.split('.')[0])
    if (found && !(found in py.loadedPackages)) wanted.add(found)
  }
  if (!wanted.size) return
  post({ type: 'progress', text: `Loading ${[...wanted].join(', ')}…` })
  try {
    const errors: string[] = []
    await py.loadPackage([...wanted], { messageCallback: () => {}, errorCallback: (m: string) => errors.push(m) })
    if (errors.length) throw new Error(errors[0])
    if (wanted.has('requests')) harness.prepare_requests()
  } finally {
    post({ type: 'progress', text: '' })
  }
}

async function install(names: string[]) {
  post({ type: 'progress', text: `Installing ${names.join(', ')}…` })
  try {
    await py.loadPackage('micropip', { messageCallback: () => {} })
    await py.pyimport('micropip').install(names)
  } finally {
    post({ type: 'progress', text: '' })
  }
}

const print = (name: 'stdout' | 'stderr', text: string) => send({ type: 'output', output: { output_type: 'stream', name, text } })

// -------------------------------------------------------------------- running

async function start(message: Extract<ToWorker, { type: 'start' }>) {
  control = new Int32Array(message.shared, 0, CONTROL_SLOTS)
  inputBytes = new Uint8Array(message.shared, CONTROL_SLOTS * 4)
  const base = `${message.base}${__PYODIDE_PATH__}`
  const { loadPyodide, version } = await import(/* @vite-ignore */ `${base}pyodide.mjs`)
  py = await loadPyodide({
    indexURL: base,
    // Python itself comes from our site; packages such as numpy come from Pyodide's CDN.
    packageBaseUrl: `https://cdn.jsdelivr.net/pyodide/v${version}/full/`,
  })
  for (const entry of Object.values(py.lockfile.packages)) for (const name of entry.imports) packageOf.set(name, entry.name)
  py.registerJsModule('_tabflux_js', host)
  py.FS.mkdirTree('/lib/tabflux')
  py.FS.writeFile(HARNESS, harnessSource)
  py.runPython(`import sys; sys.path.append('/lib/tabflux')`)
  harness = py.pyimport('tabflux')
  harness.setup()
  limitDisk()
  py.setInterruptBuffer(control)
  if (message.packages.length) await install(message.packages).catch((e) => console.warn('Could not reinstall packages', e))
  post({ type: 'ready' })
}

async function execute({ mode, code, name, count, files }: Extract<ToWorker, { type: 'exec' }>): Promise<RunResult> {
  applyFiles(files)
  const packages = mode === 'script' ? [] : (JSON.parse(harness.pip_requests(code)) as string[])
  if (packages.length) {
    try {
      await install(packages)
      post({ type: 'installed', packages })
      print('stdout', `Installed ${packages.join(', ')}\n`)
    } catch (error) {
      const text = String(error)
      const reason = /Can't find a pure Python/.test(text) ? 'it contains compiled code that has no browser version'
        : /Can't fetch metadata|404/.test(text) ? 'no package with that name was found' : 'check your connection and try again'
      print('stderr', `Could not install ${packages.join(', ')}: ${reason}.\n`)
      return { status: 'error' }
    }
    if (mode === 'shell') return { status: 'ok' }
  }
  try {
    await loadImports(code)
  } catch {
    print('stderr', 'Could not download a package this program needs. Check your internet connection and try again.\n')
    return { status: 'error' }
  }
  if (interrupted()) { clearInterrupt(); return { status: 'stopped' } }
  const began = performance.now()
  const result = mode === 'script' ? harness.run_script(code, name) : mode === 'shell' ? harness.run_shell(code) : harness.run_cell(code, count)
  return { ...JSON.parse(result), ms: performance.now() - began }
}

let queue: Promise<unknown> = Promise.resolve()
const inTurn = (work: () => Promise<unknown>) => { queue = queue.then(work) }

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === 'start')
    inTurn(() => start(data).catch((error) => post({ type: 'failed', message: String(error?.message ?? error) })))
  else if (data.type === 'prepare') inTurn(() => loadImports(data.code).catch(() => {}))
  else
    inTurn(async () => {
      try {
        const result = await execute(data)
        syncFiles()
        post({ type: 'done', result })
      } catch (error: any) {
        if (error?.type === 'KeyboardInterrupt') {
          syncFiles()
          return post({ type: 'done', result: { status: 'stopped' } })
        }
        console.error(error)
        const deep = error instanceof RangeError || /call stack|recursion/i.test(String(error))
        post({ type: 'crashed', hint: deep
          ? 'Python crashed because functions called themselves too many times. Python has been restarted.'
          : 'Python crashed while running this, often because it ran out of memory. Python has been restarted.' })
      }
    })
}
