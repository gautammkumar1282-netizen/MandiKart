import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Plus } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useCart } from '../../context/CartContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { getCheckoutAddressId, setCheckoutAddressId } from '../../lib/checkout'
import { CheckoutSteps } from '../../components/customer/CheckoutSteps'
import { AddressCard } from '../../components/customer/AddressCard'
import { AddressForm } from '../../components/customer/AddressForm'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { EmptyState } from '../../components/ui/EmptyState'
import { Notice } from '../../components/ui/Notice'
import { isServiceable } from '../../lib/business'
import type { Address, AddressInput } from '../../types'

export function CheckoutAddressPage() {
  usePageTitle('Choose a delivery address')
  const { session } = useAuth()
  const { addresses, settings, addAddress } = useData()
  const { items } = useCart()
  const { toast } = useFeedback()
  const navigate = useNavigate()
  const [addOpen, setAddOpen] = useState(false)

  const customerAddresses = addresses.filter((address) => address.customerId === session?.userId)
  const selectedId = getCheckoutAddressId()
  const [selected, setSelected] = useState<string | null>(
    selectedId ??
      customerAddresses.find((address) => address.isDefault)?.id ??
      customerAddresses[0]?.id ??
      null,
  )

  function choose(address: Address) {
    if (!isServiceable(address.pincode, settings)) {
      toast.error('This address is outside the delivery area.')
      return
    }
    setSelected(address.id)
    setCheckoutAddressId(address.id)
  }

  async function handleAdd(input: AddressInput) {
    if (!session) return
    const address = await addAddress(session.userId, input)
    setCheckoutAddressId(address.id)
    setSelected(address.id)
    setAddOpen(false)
    toast.success('Address added and selected.')
  }

  function continueToPayment() {
    if (!selected) {
      toast.error('Choose a delivery address first.')
      return
    }
    if (!items.length) {
      toast.error('Your basket is empty.')
      return
    }
    setCheckoutAddressId(selected)
    navigate('/checkout/payment')
  }

  return (
    <div className="page-container py-6 sm:py-8">
      <button
        type="button"
        onClick={() => navigate('/checkout')}
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand-800"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to checkout
      </button>
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">Checkout</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">Where should we deliver?</h1>
      <p className="mt-1 text-sm text-muted">Choose a saved address or add a new one in our delivery area.</p>

      <div className="mx-auto mt-6 max-w-2xl">
        <CheckoutSteps current={1} />
        {customerAddresses.length ? (
          <div className="space-y-3">
            {customerAddresses.map((address) => (
              <AddressCard
                key={address.id}
                address={address}
                selected={selected === address.id}
                onSelect={() => choose(address)}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No saved addresses yet"
            description="Add a delivery address to continue. We deliver only to pincodes in our service area."
            action={<Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add address</Button>}
          />
        )}

        {customerAddresses.length ? (
          <Button variant="secondary" className="mt-4 w-full border-dashed" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> Add a new address
          </Button>
        ) : null}

        <Notice tone="info" className="mt-5">
          Serviceable pincodes: {settings.serviceablePincodes.join(', ')}. This is a pincode
          check, not a live distance calculation.
        </Notice>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Link to="/checkout"><Button variant="secondary">Back</Button></Link>
          <Button onClick={continueToPayment} disabled={!selected || !items.length}>
            Continue to payment
          </Button>
        </div>
      </div>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add a delivery address"
        description="All fields except the optional ones are required."
        size="lg"
      >
        <AddressForm
          submitLabel="Add and select"
          onSubmit={handleAdd}
          onCancel={() => setAddOpen(false)}
        />
      </Modal>
    </div>
  )
}
