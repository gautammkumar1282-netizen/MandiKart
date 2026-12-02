import { Outlet } from 'react-router-dom'
import { WifiOff } from 'lucide-react'
import { CustomerHeader } from '../components/customer/Header'
import { BottomNav } from '../components/customer/BottomNav'
import { CustomerFooter } from '../components/customer/Footer'
import { InstallPrompt } from '../components/customer/InstallPrompt'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { useRouteScroll } from '../hooks/useRouteScroll'

export function CustomerLayout() {
  const online = useOnlineStatus()
  useRouteScroll()

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-brand-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>
      <CustomerHeader />
      {!online ? (
        <div className="flex items-center justify-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900">
          <WifiOff className="h-3.5 w-3.5" />
          You are offline. The app shell is available; reconnect to refresh catalog and orders.
        </div>
      ) : null}
      <main id="main-content" className="flex-1">
        <Outlet />
      </main>
      <CustomerFooter />
      <BottomNav />
      <InstallPrompt />
    </div>
  )
}
