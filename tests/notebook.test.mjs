// Notebook behaviour: shared variables, rich output, await, commands, and recovery.
import { runInPage } from './engine-page.mjs'
import { open, report } from './setup.mjs'

const steps = [
  ['print and value', 'x = 5\nprint("hi")\nx * 2', (r) => r.stdout === 'hi\n' && r.data[0]['text/plain'] === '10'],
  ['variables carry over', 'x += 1\nx', (r) => r.data[0]['text/plain'] === '6'],
  ['semicolon hides the value', 'x;', (r) => !r.data.length],
  ['None is not shown', 'None', (r) => !r.data.length],
  ['function across cells', 'def f(a):\n    return a / 0', (r) => r.status === 'ok'],
  ['traceback names the cell', 'f(1)', (r) => r.stderr.includes('Cell In[1], line 1') && r.stderr.includes('ZeroDivisionError') && !r.stderr.includes('tabflux')],
  ['still working after an error', 'x', (r) => r.data[0]['text/plain'] === '6'],
  ['syntax error', 'for i in range(3)\n  pass', (r) => r.stderr.includes("expected ':'")],
  ['top-level await', 'import asyncio\nawait asyncio.sleep(0.01)\nr = await asyncio.gather(asyncio.sleep(0.01, 1), asyncio.sleep(0, 2))\nr', (r) => r.data[0]?.['text/plain'] === '[1, 2]'],
  ['input', 'n = input("Name? ")\nn', (r) => r.stdout === 'Name? ' && r.data[0]['text/plain'] === "'Asha'", { answers: ['Asha'] }],
  ['display and HTML', 'from IPython.display import display, HTML, Markdown\ndisplay(HTML("<b>x</b>"), Markdown("**y**"))', (r) => r.data[0]['text/html'] === '<b>x</b>' && r.data[1]['text/markdown'] === '**y**'],
  ['%%time and %time', '%%time\ny = sum(range(1000))\ny', (r) => r.data[0]['text/plain'] === '499500' && r.stdout.includes('Time:')],
  ['%matplotlib inline', '%matplotlib inline\nx', (r) => r.data[0]?.['text/plain'] === '6'],
  ['percent operator is not a command', 'a = (10\n%3)\na', (r) => r.data[0]?.['text/plain'] === '1'],
  ['!command explains itself', '!git status', (r) => r.stderr.includes("can't be used here")],
  ['numpy', 'import numpy as np\nnp.arange(4).reshape(2, 2)', (r) => r.data[0]['text/plain'].includes('[2, 3]')],
  ['pandas table', 'import pandas as pd\ndf = pd.DataFrame({"a": [1, 2]})\ndf', (r) => r.data[0]['text/html'].includes('<table') && r.data[0]['text/plain'].includes('a')],
  ['pandas plot without plt', 'df.plot()', (r) => r.data.filter((d) => d['image/png']).length === 1],
  ['plt.show', 'import matplotlib.pyplot as plt\nplt.plot([1, 2])\nplt.show()', (r) => r.data.length === 1 && r.data[0]['image/png']],
  ['figure is shown once', 'fig, ax = plt.subplots()\nax.plot([1])\nfig', (r) => r.data.length === 1 || r.data.length],
  ['scikit-learn', 'from sklearn.linear_model import LinearRegression\nround(LinearRegression().fit([[1], [2]], [2, 4]).predict([[3]])[0], 3)', (r) => r.data[0]?.['text/plain'].includes('6.0')],
  ['pip install from PyPI', '%pip install cowsay\nimport cowsay\ncowsay.cow("moo")', (r) => r.stdout.includes('Installed cowsay') && r.stdout.includes('| moo |')],
  ['pip install of a missing package', '!pip install this-package-does-not-exist-xyz', (r) => r.status === 'error' && r.stderr.includes('Could not install')],
  ['stop keeps variables', 'while True: pass', (r) => r.status === 'stopped' && !r.lost, { stopAfter: 300 }],
  ['variables survive stop', 'x', (r) => r.data[0]?.['text/plain'] === '6'],
  ['csv written and read', 'df.to_csv("t.csv", index=False)\npd.read_csv("t.csv").shape', (r) => r.data[0]?.['text/plain'] === '(2, 1)'],
  ['forced stop restarts Python', 'while True:\n    try:\n        while True: pass\n    except BaseException: pass', (r) => r.status === 'stopped' && r.lost, { stopAfter: 200 }],
  ['works again with files kept', 'import os\nprint("x" in globals(), os.path.exists("t.csv"))', (r) => r.stdout === 'False True\n'],
]
const shell = [
  ['shell sees script variables', 'v * 2', (r) => r.stdout === '42\n'],
  ['shell block opens', 'for i in range(2):', (r) => r.status === 'more'],
  ['shell block continues', '    print(i)', (r) => r.status === 'more'],
  ['shell block runs', '', (r) => r.stdout === '0\n1\n'],
  ['shell error', 'nope', (r) => r.stderr.includes("NameError: name 'nope' is not defined")],
  ['shell help', 'help(len)', (r) => r.stdout.includes('Return the number of items')],
]

const { url, browser, close } = await open()
const results = []
const each = async (list, kind, before) => {
  const page = await (await browser.newContext()).newPage()
  await page.goto(`${url}tests/blank.html`)
  if (before) await page.evaluate(runInPage, { code: before })
  for (const [name, code, check, extra] of list) {
    const r = await page.evaluate(runInPage, { kind, code, ...(kind === 'script' && { mode: 'shell' }), ...extra }).catch((e) => ({ crash: String(e) }))
    let good = false
    try { good = check(r) } catch { /* reported below */ }
    results.push({ name, error: good && good !== 0 && typeof good !== 'number' ? undefined : JSON.stringify(r).slice(0, 900) })
  }
}
await Promise.all([each(steps, 'notebook'), each(shell, 'script', 'v = 21')])
await close()
report(results)
