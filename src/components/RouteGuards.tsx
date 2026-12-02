import { Link, Navigate, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import type { UserRole } from '../types'
import { useAuth } from '../context/AuthContext'
import { Button } from './ui/Button'
import { EmptyState } from './ui/EmptyState'

export function RequireRole({
  role,
  children,
  loginPath,
}: {
  role: UserRole
  children: ReactNode
  loginPath: string
}) {
  const { session, logout } = useAuth()
  const location = useLocation()

  if (!session) {
    const redirect = encodeURIComponent(`${location.pathname}${location.search}`)
    return <Navigate to={`${loginPath}?redirect=${redirect}`} replace />
  }

  if (session.role !== role) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20">
        <EmptyState
          title="This platform needs a different account"
          description={`You are signed in as ${session.name} (${session.role}). Sign out, then use the ${role} sign in for this platform.`}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" onClick={() => void logout()}>Sign out</Button>
              <Link to={loginPath}>
                <Button>Open {role} sign in</Button>
              </Link>
            </div>
          }
        />
      </div>
    )
  }

  return <>{children}</>
}
