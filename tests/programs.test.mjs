// Runs every program in tests/programs with this computer's python3 and in the browser,
// then compares what they print, how they end, and the files they leave behind.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { open, pool, report } from './setup.mjs'

const folder = new URL('./programs/', import.meta.url).pathname.replaceAll('%20', ' ')
const only = process.argv[2]
const names = readdirSync(folder).filter((f) => f.endsWith('.py') && (!only || f.includes(only))).map((f) => f.slice(0, -3))
console.log('Desktop:', execFileSync('python3', ['--version']).toString().trim())

function desktop(code, input) {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'tabflux-')))
  writeFileSync(join(cwd, 'main.py'), code)
  const run = spawnSync('python3', ['-B', '-u', 'main.py'], { cwd, input, encoding: 'utf8', env: { ...process.env, PYTHON_COLORS: '0', PYTHONUTF8: '1' } })
  const files = {}
  const walk = (dir) => readdirSync(dir).forEach((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) walk(p)
    else files[relative(cwd, p)] = readFileSync(p).toString('base64')
  })
  walk(cwd)
  const clean = (s) => s.replaceAll(`${cwd}/`, '')
  return { stdout: clean(run.stdout), stderr: clean(run.stderr), failed: run.status !== 0, files }
}

async function browserRun(page, code, input) {
  return page.evaluate(async ([code, input]) => {
    const { scriptRunner } = await import('/src/engine/index.ts')
    const { projectFiles } = await import('/src/storage/projectFiles.ts')
    projectFiles.write('main.py', code)
    const answers = input === null ? [] : input.replace(/\n$/, '').split('\n')
    const out = { stdout: '', stderr: '' }
    const result = await scriptRunner.run({
      code, mode: 'script', name: 'main.py', signal: new AbortController().signal, onClear() {}, onProgress() {},
      onOutput: (o) => { if (o.output_type === 'stream') out[o.name] += o.text; else if (o.output_type === 'error') out.stderr += o.traceback.join('\n') + '\n' },
      requestInput: async () => (answers.length ? answers.shift() : null),
    })
    const files = {}
    for (const { path } of projectFiles.getList()) files[path] = btoa(Array.from(projectFiles.bytes(path), (b) => String.fromCharCode(b)).join(''))
    return { ...out, failed: result.status !== 'ok', files, hint: result.hint }
  }, [code, input])
}

// Browsers number system errors differently, and timings always vary.
const normal = (run) => ({
  ...run,
  stdout: run.stdout.replace(/\[Errno \d+\]/g, '[Errno]'),
  stderr: run.stderr.replace(/\[Errno \d+\]/g, '[Errno]'),
  files: Object.fromEntries(Object.entries(run.files).map(([name, data]) =>
    [name, name.startsWith('log') ? atob(data).replace(/in [\d.]+s/g, '') : data])),
})

function difference(one, two) {
  const [a, b] = [normal(one), normal(two)]
  for (const key of ['stdout', 'stderr']) {
    if (a[key] === b[key]) continue
    const [x, y] = [a[key].split('\n'), b[key].split('\n')]
    const i = x.findIndex((line, n) => line !== y[n])
    const at = i < 0 ? x.length : i
    return `${key} line ${at + 1}\n  desktop: ${JSON.stringify(x[at])}\n  browser: ${JSON.stringify(y[at])}`
  }
  if (a.failed !== b.failed) return `ended differently: desktop ${a.failed ? 'error' : 'ok'}, browser ${b.failed ? 'error' : 'ok'}`
  for (const name of new Set([...Object.keys(a.files), ...Object.keys(b.files)]))
    if (a.files[name] !== b.files[name]) return `file ${name}: ${name in a.files ? (name in b.files ? 'contents differ' : 'missing in browser') : 'only in browser'}`
}

const { url, browser, close } = await open()
const results = []
await pool(names.map((name) => async () => {
  const code = readFileSync(join(folder, `${name}.py`), 'utf8')
  const inputFile = join(folder, `${name}.in`)
  const input = existsSync(inputFile) ? readFileSync(inputFile, 'utf8') : null
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    await page.goto(`${url}tests/blank.html`)
    results.push({ name, error: difference(desktop(code, input ?? ''), await browserRun(page, code, input)) })
  } catch (error) {
    results.push({ name, error: String(error) })
  } finally {
    await context.close()
  }
}), 4)
await close()
report(results)
