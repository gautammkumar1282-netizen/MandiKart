import { Navigate, Route, Routes } from 'react-router-dom'
import { RequireRole } from './components/RouteGuards'
import { AdminAuthLayout } from './layouts/AdminAuthLayout'
import { AdminLayout } from './layouts/AdminLayout'
import { NotFoundPage } from './pages/NotFoundPage'
import { AdminLoginPage } from './pages/admin/AdminLoginPage'
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage'
import { AdminProductsPage } from './pages/admin/AdminProductsPage'
import { AdminProductFormPage } from './pages/admin/AdminProductFormPage'
import { AdminInventoryPage } from './pages/admin/AdminInventoryPage'
import { AdminMandiPage } from './pages/admin/AdminMandiPage'
import { AdminOrdersPage } from './pages/admin/AdminOrdersPage'
import { AdminOrderDetailsPage } from './pages/admin/AdminOrderDetailsPage'
import { AdminDeliveryPage } from './pages/admin/AdminDeliveryPage'
import { AdminEmployeesPage } from './pages/admin/AdminEmployeesPage'
import { AdminCustomersPage } from './pages/admin/AdminCustomersPage'
import { AdminSignupsPage } from './pages/admin/AdminSignupsPage'
import { AdminPaymentsPage } from './pages/admin/AdminPaymentsPage'
import { AdminExpensesPage } from './pages/admin/AdminExpensesPage'
import { AdminReportsPage } from './pages/admin/AdminReportsPage'
import { AdminStoreSettingsPage } from './pages/admin/AdminStoreSettingsPage'
import { AdminDeliverySettingsPage } from './pages/admin/AdminDeliverySettingsPage'

export function AdminApp() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/admin" replace />} />

      <Route element={<AdminAuthLayout />}>
        <Route path="admin/login" element={<AdminLoginPage />} />
      </Route>

      <Route
        path="admin"
        element={
          <RequireRole role="admin" loginPath="/admin/login">
            <AdminLayout />
          </RequireRole>
        }
      >
        <Route index element={<AdminDashboardPage />} />
        <Route path="products" element={<AdminProductsPage />} />
        <Route path="products/new" element={<AdminProductFormPage />} />
        <Route path="products/:productId/edit" element={<AdminProductFormPage />} />
        <Route path="inventory" element={<AdminInventoryPage />} />
        <Route path="mandi" element={<AdminMandiPage />} />
        <Route path="orders" element={<AdminOrdersPage />} />
        <Route path="orders/:orderId" element={<AdminOrderDetailsPage />} />
        <Route path="delivery" element={<AdminDeliveryPage />} />
        <Route path="employees" element={<AdminEmployeesPage />} />
        <Route path="customers" element={<AdminCustomersPage />} />
        <Route path="signups" element={<AdminSignupsPage />} />
        <Route path="payments" element={<AdminPaymentsPage />} />
        <Route path="expenses" element={<AdminExpensesPage />} />
        <Route path="reports" element={<AdminReportsPage />} />
        <Route path="settings/delivery" element={<AdminDeliverySettingsPage />} />
        <Route path="settings/store" element={<AdminStoreSettingsPage />} />
      </Route>

      <Route
        path="*"
        element={
          <NotFoundPage
            homePath="/admin"
            homeLabel="Owner dashboard"
            browsePath={null}
            description="This owner console link is not valid. Return to the dashboard to continue managing the store."
          />
        }
      />
    </Routes>
  )
}
