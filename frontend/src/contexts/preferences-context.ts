import { createContext } from 'react'

export interface Preferences {
  bookingUpdates: boolean
  reservationReminders: boolean
  campusAnnouncements: boolean
  emailNotifications: boolean
  weeklyDigest: boolean
}

export interface PreferencesContextValue {
  preferences: Preferences
  savePreferences: (preferences: Preferences) => Promise<void>
}

export const defaultPreferences: Preferences = {
  bookingUpdates: true,
  reservationReminders: true,
  campusAnnouncements: true,
  emailNotifications: true,
  weeklyDigest: false,
}

export const PreferencesContext = createContext<PreferencesContextValue | null>(null)
