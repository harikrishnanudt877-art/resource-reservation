import type { UserRole } from '../contexts/auth-context'

export interface Resource {
  id: string
  name: string
  category: string
  building: string
  capacity: number
  status: 'Available' | 'Maintenance' | 'Inactive'
  image: string
  description: string
  amenities: string[]
}

export interface Reservation {
  id: string
  resourceId: string
  resource: string
  location: string
  date: string
  time: string
  startAt: string
  endAt: string
  status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled' | 'Rejected'
  owner: string
}

interface ApiResource {
  _id: string
  name: string
  category: string
  capacity: number
  status: string
  description?: string
  amenities: string[]
  imageUrl?: string
  roomNumber?: string
  buildingId?: { name?: string; code?: string; address?: string } | null
}

export function toResource(item: ApiResource): Resource {
  return {
    id: item._id,
    name: item.name,
    category: item.category,
    building: [item.buildingId?.name, item.buildingId?.code, item.roomNumber].filter(Boolean).join(' · '),
    capacity: item.capacity,
    status: item.status === 'AVAILABLE' ? 'Available' : item.status === 'MAINTENANCE' ? 'Maintenance' : 'Inactive',
    image: item.imageUrl ?? '',
    description: item.description ?? '',
    amenities: item.amenities ?? [],
  }
}

export const roleNames: Record<UserRole, string> = {
  student: 'Student',
  faculty: 'Faculty',
  admin: 'Administrator',
}
