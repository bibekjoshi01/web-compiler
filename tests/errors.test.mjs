// Explanations of common beginner errors: the right one when the cause is certain, and none otherwise.
import { runInPage } from './engine-page.mjs'
import { open, pool, report } from './setup.mjs'

// [program, part of the explanation (null for none), line, answers to input()]
const cases = [
  // Names
  ['total = 5\nprint(totl)', 'Line 2 uses `totl`, but nothing has that name. Did you mean `total`?', 2],
  ['print(total)\ntotal = 5', 'before giving it a value. That happens later, on line 2'],
  ['x = 3\nif x > 5:\n    size = 1\nprint(size)', 'Line 3 would set it, but that line did not run'],
  ['print(math.pi)', 'Add `import math` at the top'],
  ['print(hello_there)', 'put quotes around it'],
  ['done = true', 'Python writes it as `True`'],
  ['x = null', 'Python writes it as `None`'],
  ['def f():\n    inner = 1\nf()\nprint(inner)', 'exists only inside `f()`'],
  ['score = 0\ndef add():\n    score += 1\nadd()', 'Pass the outside one in as a parameter', 3],
  ['def f():\n    n += 1\nf()', 'Give it one first, such as `n = 0`', 2],
  ['def f():\n    print(n)\n    n = 1\nf()', 'before giving it a value. That happens later, on line 3', 2],
  ['def f(a):\n    if a: b = 1\n    return b\nf(0)', 'It may be inside an `if`', 3],
  ['x = input()\nfor i in range(2):\n    x = x + 1', '`x` is text and `1` is a number. Use `int(x)` to add them', 3, ['1']],
  ['class Dog:\n    @staticmethod\n    def s(): pass\nDog.s(1)', 'gives `s()` 1 value, but it takes no values', 4],
  ['count += 1', 'Give it one first, such as `count = 0`'],
  ['try:\n    1/0\nexcept ZeroDivisionError as e:\n    pass\nprint(e)', null],
  ['x = 1\ndel x\nprint(x)', null],
  // Text and numbers
  ['age = 5\nprint("Age: " + age)', '`age` is a number. Turn it into text with `str(age)`', 2],
  ['age = input()\nprint(age + 1)', '`age` is text. `input()` always gives text', 2, ['5']],
  ['age = input()\nif age > 18: print("adult")', 'compares text with a number', 2, ['5']],
  ['a = input()\nb = input()\nprint(a * b)', 'uses text in a calculation', 3, ['5', '6']],
  ['for i in range(input()): pass', 'it needs a whole number. `input()` always', 1, ['5']],
  ['total = 0\nfor x in ["1", "2"]:\n    total += x', '`x` is text and `total` is a number', 3],
  ['x = [1] + 2', null],
  ['a = [1]\na = a + 2', '`a.append(2)`', 2],
  ['print({} + 1)', null],
  // Positions and keys
  ['marks = [1, 2, 3]\nprint(marks[3])', 'uses `marks[3]`, but `marks` has 3 items, at positions 0 to 2', 2],
  ['marks = [1, 2, 3]\ni = 0\nwhile i <= 3:\n    print(marks[i])\n    i += 1', 'where `i` is 3', 4],
  ['marks = [1, 2, 3]\nprint(marks[len(marks)])', 'where `len(marks)` is 3'],
  ['a = []\na[0] = 5', '`a` is empty. To add an item, use `a.append(…)`', 2],
  ['w = "hi"\nprint(w[5])', '2 characters, at positions 0 to 1'],
  ['a = [[1, 2], [3]]\nprint(a[1][1])', '`a[1]` has 1 item, at position 0'],
  ['class L(list): pass\na = L()\nprint(a[2])', 'there is no item at that position'],
  ['a = []\na.pop()', 'already empty'],
  ['a = [1]\nprint(a["x"])', 'as a position, but it is text'],
  ['a = [1, 2]\nprint(a[len(a) / 2])', 'Use `//` instead of `/`'],
  ['ages = {"Bob": 1}\nprint(ages["bob"])', "Did you mean `'Bob'`?", 2],
  ['ages = {"1": 1}\nprint(ages[1])', "the key there is `'1'`, which is text"],
  ['ages = {"a": 1}\nprint(ages["zz"])', "`ages` has `'a'`"],
  ['ages = {}\nprint(ages["zz"])', '`ages` is empty'],
  ['import os\nprint(os.environ["nope"])', null],
  // Turning text into numbers
  ['n = int(input())', "`'abc'` is not a number", 1, ['abc']],
  ['n = int(input())', 'the text is empty', 1, ['']],
  ['n = int("3.5")', 'Use `float()` instead of `int()`'],
  ['n = float("1,000")', 'has a comma in it'],
  ['n = int("3 4")', 'Separate them with `.split()`'],
  ['n = int("zz", 16)', null],
  ['a, b = [1, 2, 3]', 'puts 3 values into 2 names'],
  ['a, b = [1]', 'puts 1 value into 2 names'],
  // Zero
  ['count = 0\nprint(10 / count)', 'divides by `count`, which is 0 here', 2],
  ['print(10 % 0)', 'divides by 0, which is not possible'],
  // None
  ['a = [2, 1]\na = a.sort()\nprint(a[0])', '`sort()` on line 2 changes `a` itself', 3],
  ['def add(a, b):\n    print(a + b)\nx = add(1, 2)\nprint(x + 1)', '`add()` on line 3, which has no `return`', 4],
  ['a = [2, 1].sort()\nfor x in a: print(x)', '`None`', 2],
  ['x = None\nx.upper()', 'it is `None`, which means it has no value', 2],
  // Things that a value does not have
  ['a = [1]\na.push(2)', 'In Python it is `append`', 2],
  ['a = [1]\nprint(a.length)', '`len(a)`'],
  ['s = "a"\ns.uper()', 'Did you mean `upper`?'],
  ['import math\nmath.squareroot(4)', 'module has nothing called `squareroot`'],
  ['class Dog:\n    def __init__(self): self.name = "Rex"\nd = Dog()\nprint(d.nme)', 'Did you mean `name`?', 4],
  // Calls
  ['def add(a, b): return a + b\nadd(1)', 'without a value for `b`', 2],
  ['def f(a, b, c): pass\nf()', '`a`, `b` and `c`'],
  ['def hi(): pass\nhi(1)', 'gives `hi()` 1 value, but it takes no values'],
  ['class Dog:\n    def bark(): pass\nDog().bark()', '`def bark(self):`'],
  ['class Dog:\n    def bark(self): pass\nd = Dog()\nd.bark(1)', 'gives `bark()` 1 value, but it takes no values', 4],
  ['class Dog:\n    def __init__(self, name): pass\nDog()', 'calls `Dog()` without a value for `name`', 3],
  ['def f(a): pass\nf(b=1)', 'no parameter with that name'],
  ['sorted([1, 2], key=lambda: 1)', null],
  ['name = input("Hi", "there")', 'takes only one text'],
  ['x = 2\nprint(x(3))', 'To multiply, use `*`'],
  ['sum = 5\nprint(sum([1, 2]))', 'since line 1', 2],
  ['marks = [1]\nprint(marks(0))', '`marks[…]`'],
  ['import random\nrandom(1, 5)', 'it is a module, not a function'],
  ['for i in 5: print(i)', '`range(5)`'],
  ['n = 5\nprint(n[0])', 'it is a number'],
  ['def f(): pass\nf[0]', 'Use round brackets to call it'],
  ['s = "cat"\ns[0] = "b"', "text can't be changed"],
  ['t = (1, 2)\nt[0] = 3', "a tuple can't be changed"],
  ['print(len(5))', 'it is a number'],
  // Files
  ['open("marks.csv")', 'no file with that name in Files'],
  ['open("Main.py")', 'Did you mean `main.py`?'],
  ['open("data/x.txt", "w")', 'no folder called `data`'],
  ['open("C:\\\\Users\\\\me\\\\a.txt")', 'a place on your computer'],
  // Code that Python cannot read
  ['x = 5\nif x > 3\n    print(x)', 'needs a `:` after `if x > 3`', 2],
  ['print("hi"', 'opens a `(` that is never closed', 1],
  ['print("hi"))', 'has a `)` without an opening bracket'],
  ['a = [1, 2)', 'Close it with `]`'],
  ['print("hi)', 'without a closing quote'],
  ["print('It's me')", 'put double quotes around it'],
  ['print(“hi”)', 'curly quotes'],
  ['x = 5\nif x = 5:\n    pass', 'To compare, use `==`', 2],
  ['5 = x', 'A name goes on the left'],
  ['print "hi"', '`print(…)`'],
  ['a = [1 2]', 'A comma'],
  ['if 1 > 2:\n    pass\nelse if 2 > 1:\n    pass', 'should use `elif`', 3],
  ['if 1 && 2: pass', 'Python writes it as `and`'],
  ['i = 1\ni++', '`i += 1`', 2],
  ['class = 5', 'keeps that word for itself'],
  ['print("a")\nelse:\n    print("b")', 'does not follow an `if`', 2],
  ['return 5', 'only works inside a function'],
  ['break', 'only works inside a loop'],
  ['if True:\nprint("x")', 'belongs to the `if` on line 1, so it must start with spaces', 2],
  ['def f():', 'nothing inside it'],
  ['x = 1\n  y = 2', 'starts with more spaces', 2],
  ['if True:\n    x = 1\n  y = 2', 'does not line up', 3],
  ['if 5 > 3 print(5)', 'starts with `if`, so it needs a `:`'],
  ['try:\n    x = 1\nprint(x)', 'The `try` above line 3 needs an `except`'],
  ['2nd = 5', "A name can't start with a number"],
  ['import datetime\ndatetime.now()', 'Did you mean `datetime.datetime.now`?'],
  ['while n < 3:\n    n += 1', 'Give it one first, such as `n = 0`', 1],
  ['x = [2, 1].sort()\nprint(x[0])', 'Give the value a name first', 2],
  // Left alone
  ['d = {a=1}', null],
  ['print(x = = 3)', null],
  ['x = None + 1', null],
  ['print("a" * "b")', null],
  ['def f(*, b): pass\nf(1)', null],
  ['def f():\n    def g(): return z\n    g()\n    z = 1\nf()', null],
  ['a = "3"\nprint(a > 4 > 1)', null],
  ['raise ValueError("invalid literal for int() with base 10: \'x\'")', null],
  ['raise IndexError("list index out of range")', null],
  ['import json\njson.loads("{")', null],
  ['assert 1 == 2', null],
  ['eval("1 +")', null],
  ['class A:\n    def __getitem__(self, i): raise KeyError(i)\nA()[1]', null],
  ['import random\nrandom.choice([])', null],
]

const { url, browser, close } = await open()
const results = []
const only = process.argv[2]
const check = (name, r, part, line) => {
  const wrong = part === null ? r.hint && `expected no explanation, got: ${r.hint}`
    : !(r.hint ?? '').includes(part) ? `expected: ${part}\ngot: ${r.hint}`
    : line && r.at?.line !== line && `expected line ${line}, got ${JSON.stringify(r.at)}`
  results.push({ name: JSON.stringify(name), error: r.status !== 'error' ? `ended with ${r.status}` : wrong || undefined })
}
// One Python runs all programs, because starting a fresh one for each would take minutes.
const driver = (programs) => `
import json, sys
from tabflux import runner
results = []
for code in json.loads(${JSON.stringify(JSON.stringify(programs))}):
    results.append(json.loads(runner.run_script(code, "main.py")))
print("RESULTS" + json.dumps(results))`
const page = async (use) => {
  const context = await browser.newContext()
  const tab = await context.newPage()
  await tab.goto(`${url}tests/blank.html`)
  await tab.evaluate(async () => { (await import('/src/storage/projectFiles.ts')).projectFiles.write('main.py', '') })
  await use(tab)
  await context.close()
}
await pool([
  () => page(async (tab) => {
    const chosen = cases.filter(([code]) => !only || code.includes(only))
    const run = await tab.evaluate(runInPage, { code: driver(chosen.map(([code]) => code)), answers: chosen.flatMap(([, , , answers]) => answers ?? []) })
    if (!run.stdout.includes('RESULTS')) return results.push({ name: 'programs', error: `${run.status} ${run.stderr.slice(-1500)}` })
    JSON.parse(run.stdout.split('RESULTS')[1]).forEach((result, i) => check(chosen[i][0], result, chosen[i][1], chosen[i][2]))
  }),
  () => page(async (tab) => {
    const cell = (code) => tab.evaluate(runInPage, { kind: 'cell', code })
    check('cell name', await cell('x = 1\nprint(later)'), 'If another cell creates it, run that cell first', 2)
    check('cell syntax', await cell('if True\n  pass'), 'Line 1 needs a `:`', 1)
    // The file itself, not the program that imports it.
    await tab.evaluate(async () => {
      const { projectFiles } = await import('/src/storage/projectFiles.ts')
      projectFiles.write('helper.py', 'def half(n):\n    return n / 0\n')
      projectFiles.write('broken.py', 'def f()\n    pass\n')
      projectFiles.write('statistics.py', 'x = 1\n')
    })
    const script = (code) => tab.evaluate(runInPage, { code })
    const inside = await script('import helper\nhelper.half(1)')
    check('imported file', inside, 'Line 2 of helper.py divides by 0', 2)
    results.push({ name: 'imported file: place', error: inside.at?.file === 'helper.py' ? undefined : JSON.stringify(inside.at) })
    check('imported file with a syntax error', await script('import broken'), 'Line 1 of broken.py needs a `:`', 1)
    check('file named like a module', await script('import statistics\nstatistics.mean([1])'), 'your own file statistics.py was loaded', 2)
  }),
], 2)
await close()
report(results)
