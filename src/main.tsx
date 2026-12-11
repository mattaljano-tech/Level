import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// Självhostade typsnitt – bara latin (å, ä, ö ingår), inga externa anrop
import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-condensed/latin-500.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'

import './styles/tokens.css'
import './styles/base.css'
import './styles/app.css'
import './styles/coach.css'

import { App } from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { installGlobalErrorHandlers } from './logic/errors'
import { SettingsProvider } from './settings'
import { handleRedirect } from './logic/spotify'
import { installAudioUnlock } from './logic/sound'
import { listenForInstallPrompt } from './logic/device'

installGlobalErrorHandlers()
installAudioUnlock()
listenForInstallPrompt()

// Kommer användaren tillbaka från Spotify byts koden mot token innan appen ritas
handleRedirect()
  .then((msg) => {
    if (msg) sessionStorage.setItem('level.spotify.msg', msg)
  })
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <ErrorBoundary>
          <SettingsProvider>
            <App />
          </SettingsProvider>
        </ErrorBoundary>
      </StrictMode>,
    )
  })
