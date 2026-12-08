import { useMemo, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '../lib/api-client'
import { ReservationContext } from './reservation-context'
import { useAuth } from './useAuth'
import type { Reservation } from '../data/campusData'

interface ApiReservation {
  _id: string
  resourceId: { _id: string; name: string; buildingId?: { name?: string; code?: string }; roomNumber?: string } | null
  purpose: string
  startAt: string
  endAt: string
  status: string
}

export interface ReservationContextValue {
  reservations: Reservation[]
  isLoading: boolean
  error: string | null
  addReservation: (reservation: { resourceId: string; purpose: string; startAt: string; endAt: string }) => Promise<void>
  cancelReservation: (id: string) => Promise<void>
}

function toReservation(item: ApiReservation): Reservation {
  const start = new Date(item.startAt)
  const end = new Date(item.endAt)
  const resource = item.resourceId
  const status = item.status.toLowerCase()
  return {
    id: item._id,
    resourceId: resource?._id ?? '',
    resource: resource?.name ?? 'Unavailable resource',
    location: [resource?.buildingId?.name, resource?.buildingId?.code, resource?.roomNumber].filter(Boolean).join(' · '),
    date: start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    time: `${start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} – ${end.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`,
    startAt: item.startAt,
    endAt: item.endAt,
    status: status === 'confirmed' ? 'Confirmed' : status === 'pending' ? 'Pending' : status === 'completed' ? 'Completed' : status === 'rejected' ? 'Rejected' : 'Cancelled',
    owner: 'You',
  }
}

export function ReservationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const reservationsQuery = useQuery({
    queryKey: ['reservations'],
    enabled: Boolean(user),
    queryFn: async () => {
      const response = await apiClient.get<{ data: ApiReservation[] }>('/reservations?pageSize=100')
      return response.data.data.map(toReservation)
    },
  })
  const value = useMemo<ReservationContextValue>(() => ({
    reservations: reservationsQuery.data ?? [],
    isLoading: reservationsQuery.isPending,
    error: reservationsQuery.error instanceof Error ? reservationsQuery.error.message : null,
    async addReservation(booking) {
      await apiClient.post('/reservations', booking)
      await queryClient.invalidateQueries({ queryKey: ['reservations'] })
    },
    async cancelReservation(id) {
      await apiClient.post(`/reservations/${encodeURIComponent(id)}/cancel`)
      await queryClient.invalidateQueries({ queryKey: ['reservations'] })
    },
  }), [reservationsQuery.data, reservationsQuery.isPending, reservationsQuery.error, queryClient])

  return <ReservationContext.Provider value={value}>{children}</ReservationContext.Provider>
}
