import { newCell, type Notebook } from './ipynb'

export const starterNotebook = (): Notebook => ({
  name: 'notebook.ipynb',
  metadata: {},
  cells: [
    newCell('markdown', '# My first notebook\n\nMix notes and code in one place. Double-click this text to edit it.'),
    newCell('code', 'numbers = [4, 8, 15, 16, 23, 42]\nprint("Total:", sum(numbers))'),
    newCell('code', ''),
  ],
})

const bars = [120, 180, 150, 240, 210].map((h, i) =>
  `<rect x="${50 + i * 90}" y="${270 - h}" width="56" height="${h}" rx="3" fill="#2563eb"/><text x="${78 + i * 90}" y="292" text-anchor="middle">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][i]}</text>`).join('')

/** Shown with `?demo`: one of each output type, for design review. */
export const demoNotebook = (): Notebook => ({
  name: 'demo.ipynb',
  metadata: {},
  cells: [
    newCell('markdown', '# Study hours\n\nA sample notebook showing **every output type**. These outputs are saved examples, not live results.'),
    newCell('code', 'hours = {"Mon": 2.0, "Tue": 3.0, "Wed": 2.5, "Thu": 4.0, "Fri": 3.5}\nprint("Total hours:", sum(hours.values()))',
      [{ output_type: 'stream', name: 'stdout', text: 'Total hours: 15.0\n' }], 1),
    newCell('code', 'import pandas as pd\n\ndf = pd.DataFrame(hours.items(), columns=["day", "hours"])\ndf.head(3)',
      [{ output_type: 'execute_result', execution_count: 2, metadata: {}, data: {
        'text/html': '<table><thead><tr><th></th><th>day</th><th>hours</th></tr></thead><tbody><tr><th>0</th><td>Mon</td><td>2.0</td></tr><tr><th>1</th><td>Tue</td><td>3.0</td></tr><tr><th>2</th><td>Wed</td><td>2.5</td></tr></tbody></table>',
      } }], 2),
    newCell('code', 'df.plot.bar(x="day", y="hours")',
      [{ output_type: 'display_data', metadata: {}, data: {
        'image/svg+xml': `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="310" viewBox="0 0 520 310" font-family="sans-serif" font-size="13" fill="#475569"><rect width="520" height="310" fill="#fff"/>${bars}<path d="M30 270H500" stroke="#94a3b8"/></svg>`,
      } }], 3),
    newCell('code', 'hours["Sat"]',
      [{ output_type: 'error', ename: 'KeyError', evalue: "'Sat'", traceback: [
        'Traceback (most recent call last):', '  Cell In[4], line 1', '    hours["Sat"]', '    ~~~~~^^^^^^^', "KeyError: 'Sat'"] }], 4),
  ],
})
