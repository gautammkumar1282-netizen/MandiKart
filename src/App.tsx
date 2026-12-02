import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { RequireRole } from './components/RouteGuards'
import { AuthLayout } from './layouts/AuthLayout'
import { CustomerLayout } from './layouts/CustomerLayout'
import { NotFoundPage } from './pages/NotFoundPage'
import { HomePage } from './pages/customer/HomePage'
import { ProductListingPage } from './pages/customer/ProductListingPage'
import { ProductDetailsPage } from './pages/customer/ProductDetailsPage'
import { SearchPage } from './pages/customer/SearchPage'
import { CartPage } from './pages/customer/CartPage'
import { CheckoutPage } from './pages/customer/CheckoutPage'
import { CheckoutAddressPage } from './pages/customer/CheckoutAddressPage'
import { CheckoutPaymentPage } from './pages/customer/CheckoutPaymentPage'
import { OrderConfirmationPage } from './pages/customer/OrderConfirmationPage'
import { OrdersPage } from './pages/customer/OrdersPage'
import { OrderDetailsPage } from './pages/customer/OrderDetailsPage'
import { OrderTrackingPage } from './pages/customer/OrderTrackingPage'
import { ProfilePage } from './pages/customer/ProfilePage'
import { AddressesPage } from './pages/customer/AddressesPage'
import { LoginPage } from './pages/customer/LoginPage'
import { RegisterPage } from './pages/customer/RegisterPage'

function CustomerOnly() {
  return (
    <RequireRole role="customer" loginPath="/login">
      <Outlet />
    </RequireRole>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<CustomerLayout />}>
        <Route index element={<HomePage />} />
        <Route path="products" element={<ProductListingPage />} />
        <Route path="categories" element={<Navigate to="/products" replace />} />
        <Route path="category/:slug" element={<Navigate to="/products" replace />} />
        <Route path="product/:slug" element={<ProductDetailsPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="cart" element={<CartPage />} />

        <Route element={<CustomerOnly />}>
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="checkout/address" element={<CheckoutAddressPage />} />
          <Route path="checkout/payment" element={<CheckoutPaymentPage />} />
          <Route path="order-confirmation/:orderId" element={<OrderConfirmationPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="orders/:orderId" element={<OrderDetailsPage />} />
          <Route path="orders/:orderId/track" element={<OrderTrackingPage />} />
          <Route path="account" element={<ProfilePage />} />
          <Route path="account/addresses" element={<AddressesPage />} />
        </Route>
      </Route>

      <Route element={<AuthLayout />}>
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
