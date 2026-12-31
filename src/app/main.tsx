import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/red-hat-text'
import '@fontsource-variable/jetbrains-mono'
import '@/styles/index.css'
import { IndexedDbBackend } from '@/storage/indexedDb'
import { projectFiles } from '@/storage/projectFiles'
import { openStorage } from '@/storage/store'
import { ToastProvider } from '@/ui/Toast'
import { App } from './App'
import { workOffline } from './offline'
import { workspaceFromUrl } from './workspaces'

workspaceFromUrl().load().catch(() => {}) // Start downloading the screen while saved work is read.
await openStorage(new IndexedDbBackend())
projectFiles.load()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider><App /></ToastProvider>
  </StrictMode>,
)
workOffline()
