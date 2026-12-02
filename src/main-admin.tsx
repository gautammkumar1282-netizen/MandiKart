import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AdminApp } from './AdminApp'
import { FeedbackProvider } from './components/ui/Feedback'
import { AuthProvider } from './context/AuthContext'
import { DataProvider } from './context/DataContext'
import './index.css'

// The owner console is intentionally not an installable PWA. Remove any
// admin-scoped service worker left behind by an older build; customer and
// rider workers keep their own scopes.
if ('serviceWorker' in navigator) {
  void navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      for (const registration of registrations) {
        if (registration.scope.endsWith('/admin/')) {
          void registration.unregister()
        }
      }
    })
    .catch(() => {})
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <FeedbackProvider>
        <AuthProvider>
          <DataProvider>
            <AdminApp />
          </DataProvider>
        </AuthProvider>
      </FeedbackProvider>
    </BrowserRouter>
  </StrictMode>,
)
