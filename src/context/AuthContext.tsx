import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authApi, type User } from '../lib/api'

type RegistrationDetails = { full_name: string; email: string; mobile: string; password: string }
type AuthContextValue = {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  signIn: (identifier: string, password: string, remember: boolean) => Promise<User>
  register: (details: RegistrationDetails) => Promise<User>
  signOut: () => Promise<void>
  updateUser: (user: User) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let active = true
    try {
      localStorage.removeItem('stillform.mock-account')
      sessionStorage.removeItem('stillform.mock-account')
    } catch { /* Browser storage can be unavailable; all authentication remains in memory/cookies. */ }
    const expired = () => { if (active) setUser(null) }
    window.addEventListener('stillform:auth-expired', expired)
    void authApi.restore().then(restored => {
      if (active) setUser(restored)
    }).catch(() => {
      if (active) setUser(null)
    }).finally(() => {
      if (active) setIsLoading(false)
    })
    return () => {
      active = false
      window.removeEventListener('stillform:auth-expired', expired)
    }
  }, [])

  const signIn = useCallback(async (identifier: string, password: string, remember: boolean) => {
    const next = await authApi.login(identifier, password, remember)
    setUser(next)
    return next
  }, [])

  const register = useCallback(async (details: RegistrationDetails) => {
    const next = await authApi.register(details)
    setUser(next)
    return next
  }, [])

  const signOut = useCallback(async () => {
    try { await authApi.logout() }
    finally { authApi.clearAccessToken(); setUser(null) }
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    user,
    isAuthenticated: Boolean(user),
    isLoading,
    signIn,
    register,
    signOut,
    updateUser: setUser,
  }), [user, isLoading, signIn, register, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
