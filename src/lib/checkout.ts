const ADDRESS_KEY = 'sabzi.checkout.address.v1'

export function getCheckoutAddressId(): string | null {
  try {
    return window.sessionStorage.getItem(ADDRESS_KEY)
  } catch {
    return null
  }
}

export function setCheckoutAddressId(addressId: string): void {
  try {
    window.sessionStorage.setItem(ADDRESS_KEY, addressId)
  } catch {
    // Session storage is optional; the default address remains available.
  }
}

export function clearCheckoutAddressId(): void {
  try {
    window.sessionStorage.removeItem(ADDRESS_KEY)
  } catch {
    // Ignore unavailable storage.
  }
}
