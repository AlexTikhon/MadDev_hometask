import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import './styles.css'

const root = document.getElementById('root')

if (root === null) {
  throw new Error('Missing application root.')
}

async function startApplication(container: HTMLElement) {
  if (import.meta.env.VITE_ENABLE_MOCK_API === 'true') {
    const { startMockApi } = await import('./mocks/browser')
    await startMockApi()
  }

  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

void startApplication(root).catch((error: unknown) => {
  console.error('Application startup failed.', error)
  root.setAttribute('role', 'alert')
  root.textContent =
    'The application could not start. Reload the page to try again.'
})
