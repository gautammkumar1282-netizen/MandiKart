export type Platform = 'customer' | 'admin' | 'delivery'

/**
 * Which of the three apps is running.
 *
 * Resolution order:
 *  1. VITE_PLATFORM build/runtime override
 *  2. subdomain (admin.* / partner.*, rider.* / delivery.*)
 *  3. path prefix (/admin, /delivery)
 *  4. customer storefront
 */
export function getPlatform(): Platform {
  const mode = import.meta.env.MODE
  if (mode === 'admin' || mode === 'delivery' || mode === 'customer') return mode

  const override = import.meta.env.VITE_PLATFORM?.trim().toLowerCase()
  if (override === 'admin' || override === 'delivery' || override === 'customer') {
    return override
  }

  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase()
    if (host.startsWith('admin.') || host.startsWith('partner.')) return 'admin'
    if (host.startsWith('rider.') || host.startsWith('delivery.')) return 'delivery'

    const path = window.location.pathname
    if (path === '/admin' || path.startsWith('/admin/')) return 'admin'
    if (path === '/delivery' || path.startsWith('/delivery/')) return 'delivery'
  }

  return 'customer'
}

export const platform = getPlatform()
