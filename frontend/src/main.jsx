import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { preloadAudio } from './lib/audio'
import './styles.css'

createRoot(document.getElementById('root')).render(<App />)
preloadAudio().catch(() => {})

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.error('Service worker registration failed:', error)
    })
  })
}
