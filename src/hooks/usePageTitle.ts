import { useEffect } from 'react'

export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = title.includes('MandiKart') ? title : `${title} · MandiKart`
    return () => {
      document.title = 'MandiKart — Fresh Vegetables Delivered'
    }
  }, [title])
}
