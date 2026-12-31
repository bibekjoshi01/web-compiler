import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/red-hat-text'
import '@fontsource-variable/red-hat-mono'
import './styles/index.css'
import { App } from './App'
import { ToastProvider } from './components/Toast'
import { openStorage } from './lib/db'
import { projectFiles } from './lib/projectFiles'

await openStorage()
projectFiles.load()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider><App /></ToastProvider>
  </StrictMode>,
)
