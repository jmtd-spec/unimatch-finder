import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import PreferredLanguageSelector from './PreferredLanguageSelector.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <PreferredLanguageSelector />
  </StrictMode>,
)
