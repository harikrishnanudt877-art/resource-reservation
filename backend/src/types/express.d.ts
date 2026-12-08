import type { UserRole } from '../modules/users/user.model'

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string
        campusId: string
        role: UserRole
        departmentIds: string[]
        permissions: string[]
        sessionId: string
      }
      platformAuth?: {
        platformAdminId: string
        sessionId: string
      }
    }
  }
}

export {}
