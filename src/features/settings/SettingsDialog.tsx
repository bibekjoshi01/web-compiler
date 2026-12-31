import { Dialog } from '@/ui/Dialog'
import { themes } from './themes'
import { FONT_SIZE, type Settings } from './useSettings'

interface Props {
  settings: Settings
  open: boolean
  onClose: () => void
}

export function SettingsDialog({ settings, open, onClose }: Props) {
  const { editor, theme, change, setTheme, reset } = settings
  return (
    <Dialog title="Editor Settings" open={open} onClose={onClose}>
      <label className="setting">
        <span>Font Size</span>
        <input type="range" min={FONT_SIZE.min} max={FONT_SIZE.max} value={editor.fontSize} aria-valuetext={`${editor.fontSize} pixels`}
          onChange={(e) => change({ fontSize: Number(e.target.value) })} />
        <output>{editor.fontSize}px</output>
      </label>
      <label className="setting">
        <span>Word Wrap<small>Wrap long lines instead of scrolling sideways</small></span>
        <input type="checkbox" checked={editor.wordWrap} onChange={(e) => change({ wordWrap: e.target.checked })} />
      </label>
      <label className="setting">
        <span>Disable Auto-Complete<small>Do not suggest code while typing</small></span>
        <input type="checkbox" checked={editor.disableAutocomplete} onChange={(e) => change({ disableAutocomplete: e.target.checked })} />
      </label>
      <fieldset className="themes">
        <legend>Color Theme</legend>
        {themes.map(({ id, name }) => (
          <label key={id}>
            <input type="radio" name="theme" value={id} checked={id === theme.id} onChange={() => setTheme(id)} />
            <span className="swatch" data-theme={id} aria-hidden="true"><i /><i /><i /></span>
            {name}
          </label>
        ))}
      </fieldset>
      <button className="btn btn-outline settings-reset" onClick={reset}>Reset to Defaults</button>
    </Dialog>
  )
}
