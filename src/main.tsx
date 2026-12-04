import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// Självhostade typsnitt – inga externa anrop
import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow-condensed/500.css'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource/barlow-condensed/700.css'

import './styles/tokens.css'
import './styles/base.css'
import './styles/app.css'

import { App } from './App'
import { SettingsProvider } from './settings'
import { handleRedirect } from './logic/spotify'

// Kommer användaren tillbaka från Spotify byts koden mot token innan appen ritas
handleRedirect()
  .then((msg) => {
    if (msg) sessionStorage.setItem('level.spotify.msg', msg)
  })
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <SettingsProvider>
          <App />
        </SettingsProvider>
      </StrictMode>,
    )
  })
