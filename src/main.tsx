import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { revealWindow } from './lib/window'
import { applyTheme, useApp } from './store'
import './index.css'

// Applied before the first paint. Waiting for the app's own init() would
// show a flash of the wrong theme on every launch.
applyTheme(useApp.getState().theme)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Safety net: if startup fails, an invisible window is far worse to debug
// than an ugly one. revealWindow() is idempotent, so the normal path wins.
setTimeout(() => void revealWindow(), 3000)
