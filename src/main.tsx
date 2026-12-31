import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/red-hat-text'
import '@fontsource-variable/red-hat-mono'
import './styles/index.css'
import { App } from './App'
import { ToastProvider } from './components/Toast'
import { openStorage } from '@/storage/store'
import { IndexedDbBackend } from '@/storage/indexedDb'
import { projectFiles } from '@/storage/projectFiles'

await openStorage(new IndexedDbBackend())
projectFiles.load()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider><App /></ToastProvider>
  </StrictMode>,
)
