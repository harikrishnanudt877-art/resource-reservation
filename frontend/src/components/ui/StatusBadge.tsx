import type { Reservation } from '../../data/campusData'

type Status = Reservation['status'] | 'Available' | 'In use' | 'Maintenance' | 'Inactive' | 'Active' | 'Suspended'

export function StatusBadge({ status }: { status: Status }) {
  const className = status.toLowerCase().replaceAll(' ', '-')
  return <span className={`status-badge status-${className}`}><span />{status}</span>
}
