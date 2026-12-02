import { Navigate, Route, Routes } from 'react-router-dom'
import { RequireRole } from './components/RouteGuards'
import { DeliveryAuthLayout } from './layouts/DeliveryAuthLayout'
import { DeliveryLayout } from './layouts/DeliveryLayout'
import { NotFoundPage } from './pages/NotFoundPage'
import { DeliveryLoginPage } from './pages/delivery/DeliveryLoginPage'
import { DeliveryOrdersPage } from './pages/delivery/DeliveryOrdersPage'
import { DeliveryOrderDetailsPage } from './pages/delivery/DeliveryOrderDetailsPage'
import { DeliveryCustomerPage } from './pages/delivery/DeliveryCustomerPage'
import { DeliveryHistoryPage } from './pages/delivery/DeliveryHistoryPage'
import { DeliveryEarningsPage } from './pages/delivery/DeliveryEarningsPage'
import { DeliveryProfilePage } from './pages/delivery/DeliveryProfilePage'

export function DeliveryApp() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/delivery/orders" replace />} />

      <Route element={<DeliveryAuthLayout />}>
        <Route path="delivery/login" element={<DeliveryLoginPage />} />
      </Route>

      <Route
        path="delivery"
        element={
          <RequireRole role="delivery" loginPath="/delivery/login">
            <DeliveryLayout />
          </RequireRole>
        }
      >
        <Route index element={<DeliveryOrdersPage />} />
        <Route path="orders" element={<DeliveryOrdersPage />} />
        <Route path="orders/:orderId" element={<DeliveryOrderDetailsPage />} />
        <Route path="orders/:orderId/customer" element={<DeliveryCustomerPage />} />
        <Route path="history" element={<DeliveryHistoryPage />} />
        <Route path="earnings" element={<DeliveryEarningsPage />} />
        <Route path="profile" element={<DeliveryProfilePage />} />
      </Route>

      <Route
        path="*"
        element={
          <NotFoundPage
            homePath="/delivery/orders"
            homeLabel="Assigned orders"
            browsePath={null}
            description="This rider app link is not valid. Return to your assigned orders to continue delivering."
          />
        }
      />
    </Routes>
  )
}
