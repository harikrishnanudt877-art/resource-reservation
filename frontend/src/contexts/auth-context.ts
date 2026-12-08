import { createContext } from 'react'

export type UserRole = 'student' | 'faculty' | 'admin'

export interface CampusUser {
  id: string
  campus: { id: string; name: string; slug: string }
  name: string
  email: string
  role: UserRole
  departmentId: string | null
  department: { name: string; code: string } | null
  authorizedDepartmentIds: string[]
  permissions: string[]
}

export interface AuthContextValue {
  user: CampusUser | null
  isLoading: boolean
  signIn: (credentials: { campusSlug: string; email: string; password: string }) => Promise<void>
  signOut: () => Promise<void>
  updateProfile: (name: string) => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
