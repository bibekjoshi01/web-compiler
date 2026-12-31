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

export const exampleNotebook = (): Notebook => ({
  name: 'study-hours.ipynb',
  metadata: {},
  cells: [
    newCell('markdown', '# Study hours\n\nA small example with a table and a chart. Choose **Run all** to see the results.\n\nThe first run downloads pandas and matplotlib, so it takes a little longer.'),
    newCell('code', 'hours = {"Mon": 2.0, "Tue": 3.0, "Wed": 2.5, "Thu": 4.0, "Fri": 3.5}\nprint("Total hours:", sum(hours.values()))'),
    newCell('code', 'import pandas as pd\n\ndf = pd.DataFrame(hours.items(), columns=["day", "hours"])\ndf'),
    newCell('code', 'import matplotlib.pyplot as plt\n\nplt.figure(figsize=(6, 3))\nplt.bar(df["day"], df["hours"])\nplt.ylabel("Hours")\nplt.show()'),
    newCell('markdown', '## Your turn\n\nChange the numbers in the first code cell, then run all the cells again.'),
  ],
})
