import { useEffect, useState } from 'react'
import { Keyboard, Moon, Sun } from 'lucide-react'
import { openShortcuts, Shortcuts } from './components/Shortcuts'
import { isDemo } from './engine'
import { workspaces } from './workspaces'

const fromHash = () => workspaces.find((w) => `#${w.id}` === location.hash)?.id ?? workspaces[0].id

export function App() {
  const [active, setActive] = useState(fromHash)
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? 'light')

  const [help, setHelp] = useState(false)

  useEffect(() => {
    const show = () => setHelp(true)
    window.addEventListener('tabflux:shortcuts', show)
    return () => window.removeEventListener('tabflux:shortcuts', show)
  }, [])
  useEffect(() => {
    const sync = () => setActive(fromHash())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try { localStorage.setItem('tabflux:theme', JSON.stringify(next)) } catch { /* storage unavailable */ }
    setTheme(next)
  }

  return (
    <div className="app">
      <nav className="rail" aria-label="Workspaces">
        <img className="rail-logo" src="/favicon.svg" alt="Tabflux" width="30" height="30" />
        {workspaces.map((w) => (
          <a key={w.id} href={`#${w.id}`} aria-current={w.id === active ? 'page' : undefined}>
            <span className="rail-icon"><img src={w.icon} alt="" width="24" height="24" /></span>
            {w.label}
          </a>
        ))}
        <span className="rail-end">
        <button className="icon-btn desktop-only" onClick={openShortcuts} title="Keyboard shortcuts" aria-label="Keyboard shortcuts"><Keyboard size={18} /></button>
        <button className="icon-btn" onClick={toggleTheme} title="Switch theme"
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
        </span>
      </nav>
      <main>
        {isDemo && <p className="demo-note">Design preview: output is scripted, your code is not run.</p>}
        {/* All stay mounted so switching never loses output or a running program. */}
        {workspaces.map(({ id, View }) => <div key={id} className="view" hidden={id !== active}><View /></div>)}
      </main>
      <Shortcuts open={help} onClose={() => setHelp(false)} />
    </div>
  )
}
