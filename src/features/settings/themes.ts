/** Colours are in styles/themes.css. `opposite` is where the sun and moon button goes. */
export const themes = [
  { id: 'light', name: 'Tabflux Light', dark: false, opposite: 'dark' },
  { id: 'dark', name: 'Tabflux Dark', dark: true, opposite: 'light' },
  { id: 'github-light', name: 'GitHub Light', dark: false, opposite: 'github-dark' },
  { id: 'github-dark', name: 'GitHub Dark', dark: true, opposite: 'github-light' },
  { id: 'solarized-light', name: 'Solarized Light', dark: false, opposite: 'solarized-dark' },
  { id: 'solarized-dark', name: 'Solarized Dark', dark: true, opposite: 'solarized-light' },
  { id: 'dracula', name: 'Dracula', dark: true, opposite: 'light' },
  { id: 'one-dark', name: 'One Dark', dark: true, opposite: 'light' },
  { id: 'monokai', name: 'Monokai', dark: true, opposite: 'light' },
  { id: 'nord', name: 'Nord', dark: true, opposite: 'light' },
  { id: 'tokyo-night', name: 'Tokyo Night', dark: true, opposite: 'light' },
] as const

export type Theme = typeof themes[number]
export type ThemeId = Theme['id']

const KEY = 'tabflux:theme' // Also read in index.html, before the first paint.
const systemTheme = (): ThemeId => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

export const currentTheme = (): ThemeId =>
  themes.find((t) => t.id === document.documentElement.dataset.theme)?.id ?? systemTheme()

/** Colours the whole app. `null` goes back to following the computer's light or dark setting. */
export function applyTheme(id: ThemeId | null) {
  const next = id ?? systemTheme()
  document.documentElement.dataset.theme = next
  try {
    if (id) localStorage.setItem(KEY, JSON.stringify(id))
    else localStorage.removeItem(KEY)
  } catch { /* storage unavailable */ }
  return next
}
