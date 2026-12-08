import { createContext } from 'react'
import type { ReservationContextValue } from './ReservationContext'

export const ReservationContext = createContext<ReservationContextValue | null>(null)
