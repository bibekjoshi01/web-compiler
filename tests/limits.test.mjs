// Endless loops, runaway memory, crashes and things a browser cannot do.
// Every case must end cleanly, keep the page responsive, and leave Python usable.
import { runInPage } from './engine-page.mjs'
import { open, pool, report } from './setup.mjs'

const has = (text, part) => text.includes(part) || `expected "${part}" in ${JSON.stringify(text.slice(-400))}`
const stopped = (r, max = 700) => (r.status === 'stopped' && !r.lost && r.stopMs < max) || `not stopped cleanly: ${r.status}, lost ${r.lost}, ${Math.round(r.stopMs)} ms`
const forced = (r) => (r.status === 'stopped' && r.lost && r.stopMs < 2500) || `not shut down: ${r.status}, lost ${r.lost}, ${Math.round(r.stopMs)} ms`

const cases = {
  'endless loop': [{ code: 'while True: pass', stopAfter: 500 }, stopped],
  'endless print': [{ code: 'i = 0\nwhile True:\n    i += 1\n    print("line", i)', stopAfter: 3000 }, (r) => stopped(r, 1500) === true ? (r.stdout.length < 300_000 && r.stdout.length > 10_000) || `kept ${r.stdout.length}` : stopped(r, 1500)],
  'loop that catches everything': [{ code: 'while True:\n    try:\n        while True: pass\n    except BaseException: pass', stopAfter: 300 }, forced],
  'input loop that catches everything': [{ code: 'while True:\n    try: input()\n    except: pass', stopAfter: 300 }, forced],
  'huge calculation': [{ code: 'x = 7 ** (10 ** 9)', stopAfter: 300 }, stopped],
  'calculation that cannot be interrupted': [{ code: 'sum(range(10 ** 13))', stopAfter: 300 }, forced],
  'stop during sleep': [{ code: 'import time\ntime.sleep(60)', stopAfter: 300 }, stopped],
  'stop during input': [{ code: 'input("? ")', stopAfter: 300 }, stopped],
  'stop during asyncio': [{ code: 'import asyncio\nasyncio.run(asyncio.sleep(60))', stopAfter: 400 }, stopped],
  'KeyboardInterrupt can be handled': [{ code: 'import time\ntry:\n    time.sleep(60)\nexcept KeyboardInterrupt:\n    print("bye")', stopAfter: 300 }, (r) => has(r.stdout, 'bye')],
  'list that never stops growing': [{ code: 'a = []\nwhile True: a.append("x" * 1_000_000 + str(len(a)))' }, (r) => has(r.stderr, 'MemoryError') === true ? has(r.hint ?? '', 'memory') : has(r.stderr, 'MemoryError')],
  'one enormous string': [{ code: 'x = "a" * (10 ** 10)' }, (r) => has(r.hint ?? '', 'memory')],
  'many small objects': [{ code: 'a = []\nwhile True: a.append([len(a)])' }, (r) => has(r.stderr + (r.hint ?? ''), 'emory')],
  'endless recursion': [{ code: 'def f(n): return f(n + 1)\nf(0)' }, (r) => has(r.stderr, 'RecursionError') === true ? has(r.hint ?? '', 'stopping condition') : has(r.stderr, 'RecursionError')],
  'recursion with the limit raised': [{ code: 'import sys\nsys.setrecursionlimit(10 ** 8)\ndef f(n): return f(n + 1) + 1\nf(0)' }, (r) => r.status === 'error' && (/Recursion/.test(r.stderr) || !!r.hint) || `got ${JSON.stringify(r)}`],
  'recursion inside objects': [{ code: 'class A:\n    def __repr__(self): return repr(self)\nprint(A())' }, (r) => r.status === 'error' && (/Recursion/.test(r.stderr) || !!r.hint) || `got ${JSON.stringify(r)}`],
  'file that never stops growing': [{ code: 'f = open("big.txt", "w")\ntry:\n    while True: f.write("x" * 1_000_000)\nexcept OSError as e:\n    print("full:", e)\nimport os\ntry: f.close()\nexcept OSError: pass\nos.remove("big.txt")\nopen("small.txt", "w").write("ok")\nprint(open("small.txt").read())' }, (r) => has(r.stdout, 'full:') === true ? has(r.stdout, 'ok') : has(r.stdout + r.stderr, 'full:')],
  'very long line': [{ code: 'print("x" * 5_000_000)\nprint("after")' }, (r) => has(r.stdout, 'after')],
  'threads': [{ code: 'import threading\nthreading.Thread(target=print).start()' }, (r) => has(r.hint ?? r.stderr, "can't start Python threads")],
  'subprocess': [{ code: 'import subprocess\nsubprocess.run(["ls"])' }, (r) => has(r.hint ?? r.stderr, "can't start other programs")],
  'multiprocessing': [{ code: 'from multiprocessing import Pool\nPool(2)' }, (r) => has(r.hint ?? r.stderr, 'process')],
  'tkinter': [{ code: 'import tkinter' }, (r) => has(r.hint ?? r.stderr, 'Desktop windows')],
  'missing package': [{ code: 'import some_missing_pkg' }, (r) => has(r.hint ?? '', 'pip install some_missing_pkg')],
  'os._exit': [{ code: 'import os\nprint("a", flush=True)\nos._exit(3)' }, (r) => (r.status === 'error' && r.stdout === 'a\n') || JSON.stringify(r)],
  'crash': [{ code: 'import ctypes\nctypes.string_at(0xFFFFFFF0, 50)' }, (r) => r.status === 'error' || JSON.stringify(r)],
  'blocked website': [{ code: 'import requests\nrequests.get("https://example.invalid/")' }, (r) => has(r.hint ?? r.stderr, 'refuse requests')],
  'system command': [{ code: 'import os\nos.system("dir")' }, (r) => has(r.stderr, 'not available in the browser')],
  'clear screen': [{ code: 'import os\nprint("old")\nos.system("cls")\nprint("new")' }, (r) => r.stdout === 'new\n' || r.stdout],
  'progress bar': [{ code: 'for i in range(4): print(f"\\r{i * 25}%", end="", flush=True)\nprint("\\rdone")' }, (r) => r.stdout === 'done\n' || r.stdout === 'done%\n' || JSON.stringify(r.stdout)],
}

const { url, browser, close } = await open()
const results = []
const only = process.argv[2]
await pool(Object.entries(cases).filter(([n]) => !only || n.includes(only)).map(([name, [request, check]]) => async () => {
  const context = await browser.newContext()
  const work = (async () => {
    const page = await context.newPage()
    await page.goto(`${url}tests/blank.html`)
    const result = await page.evaluate(runInPage, request)
    const verdict = check(result)
    if (verdict !== true) return String(verdict)
    if (result.frozen > 1000) return `the page froze for ${Math.round(result.frozen)} ms`
    const next = await page.evaluate(runInPage, { code: 'print(6 * 7)' })
    if (next.stdout !== '42\n') return `the next run failed: ${JSON.stringify(next)}`
  })()
  const timeout = new Promise((resolve) => setTimeout(resolve, 45_000, 'did not end within 45 s'))
  results.push({ name, error: await Promise.race([work, timeout]).catch(String) })
  await context.close()
}), 4)
await close()
report(results)
