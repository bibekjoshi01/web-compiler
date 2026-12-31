/// <reference lib="webworker" />
import type { PyodideInterface } from 'pyodide'
import type { RunResult } from '../../types'
import type { ToWorker } from '../protocol'
import { clearInterrupt, interrupted, openChannel, post, print } from './channel'
import { applyFiles, syncFiles } from './files'
import { host } from './host'
import { limitDisk, limitMemory } from './limits'
import { indexPackages, install, loadImports } from './packages'
import { parseResult, runtime } from './runtime'

declare const __PYODIDE_PATH__: string
const HARNESS = '/lib/tabflux_harness/tabflux'
const harnessFiles = import.meta.glob<string>('../harness/tabflux/*.py', { query: '?raw', import: 'default', eager: true })

async function start(message: Extract<ToWorker, { type: 'start' }>) {
  const control = openChannel(message.shared)
  limitMemory()
  const base = `${message.base}${__PYODIDE_PATH__}`
  const { loadPyodide, version } = await import(/* @vite-ignore */ `${base}pyodide.mjs`)
  const py = (runtime.py = await loadPyodide({
    indexURL: base,
    // Python itself comes from our site; packages such as numpy come from Pyodide's CDN.
    packageBaseUrl: `https://cdn.jsdelivr.net/pyodide/v${version}/full/`,
  }) as PyodideInterface)
  indexPackages()
  py.registerJsModule('_tabflux_js', host)
  py.FS.mkdirTree(HARNESS)
  for (const [path, source] of Object.entries(harnessFiles)) py.FS.writeFile(`${HARNESS}/${path.split('/').at(-1)}`, source)
  py.runPython(`import sys; sys.path.append('${HARNESS.slice(0, HARNESS.lastIndexOf('/'))}')`)
  runtime.harness = py.pyimport('tabflux')
  runtime.harness.setup()
  limitDisk()
  py.setInterruptBuffer(control)
  if (message.packages.length) await install(message.packages).catch((e) => console.warn('Could not reinstall packages', e))
  post({ type: 'ready' })
}

async function execute({ mode, code, name, count, files }: Extract<ToWorker, { type: 'exec' }>): Promise<RunResult> {
  const { harness } = runtime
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
  return { ...parseResult(result), ms: performance.now() - began }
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
