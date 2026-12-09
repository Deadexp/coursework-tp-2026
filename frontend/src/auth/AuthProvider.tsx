import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as api from '../api/auth'
import { tokenStorage } from '../api/client'
import { AuthContext } from './context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<api.User | null>(null)
  const [loading, setLoading] = useState(() => tokenStorage.get() !== null)

  useEffect(() => {
    if (!tokenStorage.get()) return
    api
      .fetchMe()
      .then(setUser)
      .catch(() => tokenStorage.clear()) // токен просрочен или битый — просто выходим
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const { access_token } = await api.login(email, password)
    tokenStorage.set(access_token)
    setUser(await api.fetchMe())
  }, [])

  const register = useCallback(
    async (data: api.RegisterData) => {
      await api.register(data)
      await login(data.email, data.password)
    },
    [login],
  )

  const logout = useCallback(() => {
    tokenStorage.clear()
    setUser(null)
  }, [])

  const refreshUser = useCallback(async () => {
    const token = tokenStorage.get()
    if (!token) return
    const updatedUser = await api.fetchMe()
    if (tokenStorage.get() === token) setUser(updatedUser)
  }, [])

  const saveProfile = useCallback(async (displayName: string | null, avatar: File | null) => {
    const token = tokenStorage.get()
    const updatedUser = await api.updateProfile(displayName, avatar)
    if (token && tokenStorage.get() === token) setUser(updatedUser)
  }, [])

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refreshUser, saveProfile }),
    [user, loading, login, register, logout, refreshUser, saveProfile],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
