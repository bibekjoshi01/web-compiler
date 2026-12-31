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
