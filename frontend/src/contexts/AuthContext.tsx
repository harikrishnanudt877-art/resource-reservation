import { useMemo, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { apiClient } from '../lib/api-client'
import { AuthContext, type AuthContextValue, type CampusUser } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { data: user = null, isPending } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      try {
        const response = await apiClient.get<{ data: { user: CampusUser } }>('/auth/me')
        return response.data.data.user
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 401) return null
        throw error
      }
    },
    retry: false,
    staleTime: Infinity,
  })
  const value = useMemo<AuthContextValue>(() => ({
    user,
    isLoading: isPending,
    async signIn(credentials) {
      const response = await apiClient.post<{ data: { user: CampusUser } }>('/auth/login', credentials)
      // Keep the successful login result; do not invalidate ['auth', 'me'] here.
      // Doing so immediately calls /auth/me again before the app has settled.
      queryClient.setQueryData(['auth', 'me'], response.data.data.user)
    },
    async signOut() {
      try {
        await apiClient.post('/auth/logout')
      } finally {
        queryClient.clear()
        queryClient.setQueryData(['auth', 'me'], null)
      }
    },
    async updateProfile(name) {
      const response = await apiClient.patch<{ data: { user: CampusUser } }>('/auth/me', { name })
      queryClient.setQueryData(['auth', 'me'], response.data.data.user)
    },
  }), [user, isPending, queryClient])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
