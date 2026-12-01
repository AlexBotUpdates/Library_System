/**
 * @file ProtectedRoute.tsx
 * Client-side route guards are strictly for user-flow optimization and navigation UX only.
 * Real authentication and role-based security enforcement reside exclusively on the backend API.
 */
import { Navigate, Outlet } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

interface Props {
  role?: 'CUSTOMER' | 'LIBRARIAN'
}

export default function ProtectedRoute({ role }: Props) {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Validating session"
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#09090b] text-neutral-300"
      >
        <Loader2 className="h-5 w-5 animate-spin text-neutral-400" aria-hidden="true" />
        <span className="text-sm text-neutral-400">Validating session…</span>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (role && user.role !== role) {
    return <Navigate to={user.role === 'LIBRARIAN' ? '/librarian' : '/dashboard'} replace />
  }

  return <Outlet />
}
