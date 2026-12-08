import { useMemo, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './useAuth'
import { apiClient } from '../lib/api-client'
import {
  defaultPreferences,
  PreferencesContext,
  type Preferences,
} from './preferences-context'

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const preferencesQuery = useQuery({
    queryKey: ['preferences', user?.id],
    enabled: Boolean(user),
    queryFn: async () => (await apiClient.get<{ data: Preferences }>('/auth/me/preferences')).data.data,
  })
  const value = useMemo(() => ({
    preferences: preferencesQuery.data ?? defaultPreferences,
    async savePreferences(next: Preferences) {
      const response = await apiClient.patch<{ data: Preferences }>('/auth/me/preferences', next)
      queryClient.setQueryData(['preferences', user?.id], response.data.data)
    },
  }), [preferencesQuery.data, queryClient, user?.id])

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}
