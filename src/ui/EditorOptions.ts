import { createContext } from 'react'

/** Choices that apply to every editor. App provides them, so a change reaches all open editors at once. */
export const EditorOptions = createContext({ wordWrap: false, autocomplete: true })
