import { AuthLayout } from './AuthLayout'

export function AdminAuthLayout() {
  return (
    <AuthLayout
      eyebrow="MandiKart Partner · Owner console"
      headline="Run the store, not the chaos."
      blurb="Orders, stock, mandi purchases, riders, payments and reports in one secure workspace. This console is separate from the customer storefront."
      subtitle="Owner console"
      backTo={null}
      footerLeft="MandiKart Partner"
      footerRight="Owner console · Supabase"
    />
  )
}
