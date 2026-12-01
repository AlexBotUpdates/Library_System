import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { authApi, UserProfile, LoginPayload } from '../api/auth'

interface AuthContextValue {
  user:      UserProfile | null
  isLoading: boolean
  login:     (data: LoginPayload) => Promise<void>
  logout:    () => Promise<void>
  refresh:   () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user,      setUser]      = useState<UserProfile | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const res = await authApi.me()
      setUser(res.data.data)
    } catch {
      setUser(null)
    }
  }, [])

  useEffect(() => {
    refresh().finally(() => setIsLoading(false))
  }, [refresh])

  const login = useCallback(async (data: LoginPayload) => {
    await authApi.login(data)
    await refresh()
  }, [refresh])

  const logout = useCallback(async () => {
    try { await authApi.logout() } catch { }
    setUser(null)
    window.location.href = '/login'
  }, [])

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>')
  return ctx
}

export function useIsLibrarian(): boolean {
  const { user } = useAuth()
  return user?.role === 'LIBRARIAN'
}
