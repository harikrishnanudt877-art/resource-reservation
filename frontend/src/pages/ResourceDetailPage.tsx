import { motion } from 'framer-motion'
import { ArrowLeft, ArrowUpRight, Check, MapPin, ShieldCheck, Users } from 'lucide-react'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BookingModal } from '../components/reservations/BookingModal'
import { StatusBadge } from '../components/ui/StatusBadge'
import { useReservations } from '../contexts/useReservations'
import { toResource } from '../data/campusData'
import { apiClient } from '../lib/api-client'

export function ResourceDetailPage() {
  const { resourceId } = useParams()
  const navigate = useNavigate()
  const [bookingOpen, setBookingOpen] = useState(false)
  const [booked, setBooked] = useState(false)
  const { addReservation } = useReservations()
  const resourceQuery = useQuery({
    queryKey: ['resources', resourceId],
    enabled: Boolean(resourceId),
    queryFn: async () => {
      const response = await apiClient.get<{ data: Parameters<typeof toResource>[0] }>(`/resources/${encodeURIComponent(resourceId!)}`)
      return toResource(response.data.data)
    },
  })
  const resource = resourceQuery.data

  async function confirmBooking(date: string, time: string, duration: number, purpose: string) {
    if (!resource) return
    const startAt = new Date(`${date}T${time}:00`)
    const endAt = new Date(startAt.getTime() + duration * 60 * 60 * 1000)
    await addReservation({
      resourceId: resource.id,
      purpose,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
    })
    setBookingOpen(false)
    setBooked(true)
    window.setTimeout(() => navigate('/app/reservations'), 1000)
  }

  if (resourceQuery.isPending) return <div className="empty-state" role="status">Loading resource details…</div>
  if (resourceQuery.isError || !resource) return <div className="empty-state" role="alert"><h2>We couldn’t load that space</h2><p>{resourceQuery.error instanceof Error ? resourceQuery.error.message : 'It may have moved or is no longer available.'}</p><button className="button button-secondary" onClick={() => void resourceQuery.refetch()}>Try again</button><Link className="button button-primary" to="/app/resources">Explore resources</Link></div>

  return (
    <motion.div className="resource-detail-page" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <Link to="/app/resources" className="back-link"><ArrowLeft size={15} /> Back to resources</Link>
      <div className="detail-hero">{resource.image ? <img src={resource.image} alt={resource.name} /> : <div className="resource-image-empty" aria-hidden="true" />}<span className="resource-category">{resource.category}</span></div>
      <div className="detail-content">
        <section className="detail-main">
          <div className="detail-title-row"><div><p className="eyebrow">CAMPUS RESOURCE</p><h1>{resource.name}</h1><p className="resource-location"><MapPin size={15} />{resource.building || 'Campus location'}</p></div><StatusBadge status={resource.status} /></div>
          {resource.description && <p className="detail-description">{resource.description}</p>}
          <div className="detail-facts"><span><Users size={18} /><b>Up to {resource.capacity}</b><small>capacity</small></span><span><b>{resource.category}</b><small>resource type</small></span></div>
          {resource.amenities.length > 0 && <div className="detail-section"><h2>Resource details</h2><div className="amenity-grid">{resource.amenities.map((amenity) => <span key={amenity}><Check size={15} />{amenity}</span>)}</div></div>}
          <div className="detail-section policy-panel"><ShieldCheck size={19} /><div><b>Before you book</b><p>Reservation availability and approval follow your campus policies.</p></div><ArrowUpRight size={16} /></div>
        </section>
        <aside className="booking-side-card"><p className="eyebrow">PLAN YOUR VISIT</p><h2>Make it yours.</h2><p>Choose an available time and submit your reservation request.</p><div className="detail-availability">{resource.status === 'Available' ? <span className="availability-dot" /> : <span className="detail-status-dot" />}<span>{resource.status}</span><Link to="/app/reservations">View calendar</Link></div><button className="button button-primary detail-book-button" disabled={resource.status !== 'Available'} onClick={() => setBookingOpen(true)}>{booked ? 'Reserved — taking you there…' : 'Reserve this space'} <ArrowUpRight size={16} /></button><small className="side-note">Subject to campus reservation policy</small></aside>
      </div>
      {bookingOpen && <BookingModal resource={resource} onClose={() => setBookingOpen(false)} onBook={confirmBooking} />}
    </motion.div>
  )
}
