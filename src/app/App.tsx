import { useEffect, useMemo, useState } from 'react'
import { Keyboard, Moon, Settings2, Sun } from 'lucide-react'
import { SettingsDialog } from '@/features/settings/SettingsDialog'
import { useSettings } from '@/features/settings/useSettings'
import { openShortcuts, Shortcuts } from '@/features/shared/Shortcuts'
import { EditorOptions } from '@/ui/EditorOptions'
import { workspaces } from './workspaces'

const fromHash = () => workspaces.find((w) => `#${w.id}` === location.hash)?.id ?? workspaces[0].id

export function App() {
  const [active, setActive] = useState(fromHash)
  const settings = useSettings()
  const [settingsOpen, setSettingsOpen] = useState(false)

  const { wordWrap, disableAutocomplete } = settings.editor
  const editorOptions = useMemo(() => ({ wordWrap, autocomplete: !disableAutocomplete }), [wordWrap, disableAutocomplete])

  useEffect(() => workspaces.find((w) => w.id === active)?.warm(), [active])
  useEffect(() => {
    const sync = () => setActive(fromHash())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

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
        <button className="icon-btn" onClick={() => setSettingsOpen(true)} title="Editor settings" aria-label="Editor settings"><Settings2 size={18} /></button>
        <button className="icon-btn desktop-only" onClick={openShortcuts} title="Keyboard shortcuts" aria-label="Keyboard shortcuts"><Keyboard size={18} /></button>
        <button className="icon-btn" onClick={() => settings.setTheme(settings.theme.opposite)} title="Switch theme"
          aria-label={`Switch to ${settings.theme.dark ? 'light' : 'dark'} theme`}>{settings.theme.dark ? <Sun size={18} /> : <Moon size={18} />}</button>
        </span>
      </nav>
      <main>
        {/* All stay mounted so switching never loses output or a running program. */}
        <EditorOptions value={editorOptions}>
          {workspaces.map(({ id, View }) => <div key={id} className="view" hidden={id !== active}><View /></div>)}
        </EditorOptions>
      </main>
      <Shortcuts />
      <SettingsDialog settings={settings} open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  )
}
