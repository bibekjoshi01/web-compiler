import { useLayoutEffect, useState } from 'react'
import { useStored } from '@/storage/useStored'
import { applyTheme, currentTheme, themes, type ThemeId } from './themes'

export const FONT_SIZE = { min: 8, max: 32 }

interface EditorSettings {
  fontSize: number
  wordWrap: boolean
  disableAutocomplete: boolean
}

// Phones zoom the page when text being typed is smaller than 16px.
const defaults: EditorSettings = {
  fontSize: matchMedia('(max-width: 760px)').matches ? 16 : 14,
  wordWrap: false,
  disableAutocomplete: false,
}

/** Used once, in App. Only what the learner changed is stored. */
export function useSettings() {
  const [stored, setStored] = useStored<Partial<EditorSettings>>('editorSettings', {}, { quiet: true })
  const [themeId, setThemeId] = useState(currentTheme)
  const editor = { ...defaults, ...stored }

  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--code-size', `${editor.fontSize}px`)
  }, [editor.fontSize])

  return {
    editor,
    theme: themes.find((t) => t.id === themeId)!,
    change: (next: Partial<EditorSettings>) => setStored((now) => ({ ...now, ...next })),
    setTheme: (id: ThemeId) => setThemeId(applyTheme(id)),
    reset: () => { setStored({}); setThemeId(applyTheme(null)) },
  }
}
export type Settings = ReturnType<typeof useSettings>
