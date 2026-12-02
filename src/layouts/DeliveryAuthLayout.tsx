import { AuthLayout } from './AuthLayout'
import { InstallPrompt } from '../components/customer/InstallPrompt'

export function DeliveryAuthLayout() {
  return (
    <>
      <AuthLayout
        eyebrow="MandiKart Rider · Delivery app"
        headline="Your route, clearly."
        blurb="See assigned jobs, confirm pickups, share live location and complete handoffs. This app is separate from the customer storefront and the owner console."
        subtitle="Rider app"
        backTo={null}
        footerLeft="MandiKart Rider"
        footerRight="Delivery app · Supabase"
      />
      <InstallPrompt
        appName="MandiKart Rider"
        description="Install the rider app for assigned jobs, live location and handoff OTPs."
        dismissKey="sabzi.install-prompt-rider-dismissed.v1"
      />
    </>
  )
}
