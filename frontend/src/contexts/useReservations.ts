import { useContext } from 'react'
import { ReservationContext } from './reservation-context'

export function useReservations() {
  const context = useContext(ReservationContext)
  if (!context) throw new Error('useReservations must be used within ReservationProvider')
  return context
}
