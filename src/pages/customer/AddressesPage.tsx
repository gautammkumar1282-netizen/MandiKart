import { useState } from 'react'
import { MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { AddressCard } from '../../components/customer/AddressCard'
import { AddressForm } from '../../components/customer/AddressForm'
import { EmptyState } from '../../components/ui/EmptyState'
import { Notice } from '../../components/ui/Notice'
import type { Address, AddressInput } from '../../types'

export function AddressesPage() {
  usePageTitle('Saved addresses')
  const { session } = useAuth()
  const { addresses, settings, addAddress, updateAddress, deleteAddress, setDefaultAddress } = useData()
  const { confirm, toast } = useFeedback()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Address | null>(null)

  const customerAddresses = addresses.filter((address) => address.customerId === session?.userId)

  function openAdd() {
    setEditing(null)
    setModalOpen(true)
  }

  function openEdit(address: Address) {
    setEditing(address)
    setModalOpen(true)
  }

  async function handleSubmit(input: AddressInput) {
    if (!session) return
    if (editing) {
      await updateAddress(editing.id, input)
      toast.success('Address updated.')
    } else {
      await addAddress(session.userId, input)
      toast.success('Address added.')
    }
    setModalOpen(false)
  }

  async function handleDelete(address: Address) {
    const ok = await confirm({
      title: `Remove “${address.label}”?`,
      description: 'This address will no longer be available at checkout.',
      confirmLabel: 'Remove address',
      tone: 'danger',
    })
    if (!ok) return
    await deleteAddress(address.id)
    toast.info('Address removed.')
  }

  async function handleDefault(address: Address) {
    if (!session || address.isDefault) return
    try {
      await setDefaultAddress(session.userId, address.id)
      toast.success(`${address.label} is now your default address.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The default address could not be changed.')
    }
  }

  return (
    <div className="page-container py-6 sm:py-8">
      <PageHeader
        eyebrow="Account"
        title="Saved addresses"
        description="Delivery addresses available at checkout. We currently deliver by pincode within our service area."
        actions={
          <Button onClick={openAdd}>
            <Plus className="h-4 w-4" /> Add address
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        <div>
          {customerAddresses.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {customerAddresses.map((address) => (
                <AddressCard
                  key={address.id}
                  address={address}
                  actions={
                    <>
                      <Button size="sm" variant="ghost" onClick={() => openEdit(address)}>
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </Button>
                      {!address.isDefault ? (
                        <Button size="sm" variant="ghost" onClick={() => handleDefault(address)}>
                          <Star className="h-3.5 w-3.5" /> Set default
                        </Button>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-brand-700">
                          <Star className="h-3.5 w-3.5 fill-current" /> Default
                        </span>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ml-auto text-muted hover:text-tomato"
                        onClick={() => handleDelete(address)}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </Button>
                    </>
                  }
                />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<MapPin className="h-6 w-6" />}
              title="No saved addresses"
              description="Add a delivery address once and it will be ready for every order."
              action={<Button onClick={openAdd}>Add your first address</Button>}
            />
          )}
        </div>

        <aside className="space-y-4">
          <Notice tone="info" title="Delivery area">
            We currently deliver to {settings.serviceablePincodes.join(', ')} in {settings.city}.
            Serviceability is checked by pincode, and delivery distance is shown as a guide.
          </Notice>
          <div className="rounded-2xl border border-line bg-cream/50 p-4">
            <p className="text-xs font-bold text-ink">Address tips</p>
            <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted">
              <li>• Include the building name and flat number.</li>
              <li>• Add a landmark our rider can find quickly.</li>
              <li>• Keep the recipient’s phone number reachable.</li>
            </ul>
          </div>
        </aside>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit address' : 'Add a delivery address'}
        description="We will only save the address if the pincode is in the current service area."
        size="lg"
      >
        <AddressForm
          initial={editing ?? undefined}
          submitLabel={editing ? 'Save changes' : 'Add address'}
          onSubmit={handleSubmit}
          onCancel={() => setModalOpen(false)}
        />
      </Modal>
    </div>
  )
}
