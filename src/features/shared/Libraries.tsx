import { useEffect, useState } from 'react'
import { listLibraries, type Library } from '@/engine'
import { Dialog } from '@/ui/Dialog'
import { useOpenEvent } from './useOpenEvent'

const EVENT = 'tabflux:libraries'
export const openLibraries = () => window.dispatchEvent(new Event(EVENT))

/** Package name, what to import, and what it is for. */
const popular: [string, string, string][] = [
  ['numpy', 'numpy', 'Fast maths with arrays'],
  ['pandas', 'pandas', 'Tables and data analysis'],
  ['matplotlib', 'matplotlib', 'Charts and plots'],
  ['scipy', 'scipy', 'Science and engineering'],
  ['scikit-learn', 'sklearn', 'Machine learning'],
  ['sympy', 'sympy', 'Algebra and calculus'],
  ['statsmodels', 'statsmodels', 'Statistics'],
  ['networkx', 'networkx', 'Graphs and networks'],
  ['pillow', 'PIL', 'Open and edit images'],
  ['opencv-python', 'cv2', 'Computer vision'],
  ['beautifulsoup4', 'bs4', 'Read data out of web pages'],
  ['requests', 'requests', 'Get data from websites that allow it'],
  ['sqlalchemy', 'sqlalchemy', 'Work with databases'],
  ['nltk', 'nltk', 'Work with human language'],
  ['pytest', 'pytest', 'Test your code'],
]

export function Libraries() {
  const [open, close] = useOpenEvent(EVENT)
  const [all, setAll] = useState<Library[]>([])
  const [failed, setFailed] = useState(false)
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!open || all.length) return
    setFailed(false)
    listLibraries().then(setAll, () => setFailed(true))
  }, [open, all.length])

  const wanted = search.trim().toLowerCase()
  const has = (...texts: string[]) => texts.some((text) => text.toLowerCase().includes(wanted))
  const top = popular.filter((row) => has(...row))
  const rest = all.filter(({ name }) => has(name) && !popular.some(([known]) => known === name))

  return (
    <Dialog title="Available libraries" open={open} onClose={() => { setSearch(''); close() }}>
      <p className="dialog-note">Just import a library to use it. It downloads the first time. Python's built-in modules, such as <code>math</code> and <code>random</code>, work too.</p>
      <input className="search" type="search" placeholder="Search libraries" aria-label="Search libraries" value={search} onChange={(e) => setSearch(e.target.value)} />
      {top.length > 0 && (
        <section>
          <h3>Popular</h3>
          <dl>{top.map(([name, module, use]) => (
            <div key={name}><dt>{name}<small>{use}</small></dt><dd><code>import {module}</code></dd></div>
          ))}</dl>
        </section>
      )}
      {rest.length > 0 && (
        <section>
          <h3>{wanted ? 'More' : `${rest.length} more`}</h3>
          <ul className="library-list">{rest.map(({ name, version }) => <li key={name} title={`Version ${version}`}>{name}</li>)}</ul>
        </section>
      )}
      {failed && <p className="dialog-note" role="alert">The full list could not be loaded. Check your connection and open this again.</p>}
      {all.length > 0 && !top.length && !rest.length && (
        <p className="dialog-note" role="status">No library matches “{search.trim()}”. In a notebook, you can try <code>%pip install {wanted}</code>.</p>
      )}
    </Dialog>
  )
}
