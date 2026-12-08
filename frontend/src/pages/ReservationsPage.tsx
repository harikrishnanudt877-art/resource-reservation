import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Filter, Plus, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { StatusBadge } from '../components/ui/StatusBadge'
import { useReservations } from '../contexts/useReservations'
import { PageHeader } from '../components/ui/PageHeader'

const pageSize = 4
const weekDays = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
const filters = ['All reservations', 'Confirmed', 'Pending', 'Completed', 'Cancelled', 'Rejected']

export function ReservationsPage() {
  const { reservations, cancelReservation, isLoading, error } = useReservations()
  const [filter, setFilter] = useState('All reservations')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [weekOffset, setWeekOffset] = useState(0)
  const [selectedDate, setSelectedDate] = useState(new Date())
  const [cancelId, setCancelId] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')

  const visible = useMemo(() => reservations
    .filter((item) => filter === 'All reservations' || item.status === filter)
    .filter((item) => `${item.resource} ${item.location} ${item.id}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => b.startAt.localeCompare(a.startAt)), [reservations, filter, search])
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize))
  const pageItems = visible.slice((page - 1) * pageSize, page * pageSize)
  const today = new Date()
  const monday = new Date(today)
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7) + weekOffset * 7)
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday)
    date.setDate(monday.getDate() + index)
    return date
  })
  const selectedBookings = visible.filter((item) => new Date(item.startAt).toDateString() === selectedDate.toDateString())

  function changeWeek(offset: number) {
    setWeekOffset(offset)
    const nextMonday = new Date(today)
    nextMonday.setDate(today.getDate() - ((today.getDay() + 6) % 7) + offset * 7)
    setSelectedDate(nextMonday)
  }

  function applyFilter(value: string) {
    setFilter(value)
    setPage(1)
  }

  return (
    <motion.div className="reservations-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <PageHeader eyebrow="YOUR CAMPUS PLANS" title="My reservations" description="Keep every booking, check-in and campus plan in one place." actions={<Link to="/app/resources" className="button button-primary"><Plus size={16} /> New reservation</Link>} />
      <section className="calendar-panel panel">
        <div className="calendar-toolbar"><div><p className="eyebrow">WEEK VIEW</p><h2>{week[0]?.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} – {week[6]?.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</h2></div><div className="calendar-controls"><button className="button button-secondary button-small" onClick={() => changeWeek(0)}>Today</button><button className="icon-button" aria-label="Previous week" onClick={() => changeWeek(weekOffset - 1)}><ChevronLeft size={17} /></button><button className="icon-button" aria-label="Next week" onClick={() => changeWeek(weekOffset + 1)}><ChevronRight size={17} /></button><span className="calendar-view-label">Week view</span></div></div>
        <div className="week-grid">{week.map((date, index) => <button key={date.toISOString()} className={`week-day ${date.toDateString() === selectedDate.toDateString() ? 'week-day-today' : ''}`} onClick={() => setSelectedDate(date)}><span>{weekDays[index]}</span><b>{date.getDate()}</b>{reservations.some((item) => new Date(item.startAt).toDateString() === date.toDateString()) ? <i /> : <small />}</button>)}</div>
        <div className="calendar-agenda">{isLoading ? <div className="agenda-empty" role="status">Loading reservations…</div> : selectedBookings.length ? selectedBookings.map((item, index) => <div className="agenda-event" key={item.id}><span className={`agenda-event-line ${index % 2 ? 'agenda-line-lilac' : ''}`} /><div><b>{item.resource}</b><span>{item.location}</span></div><span className="agenda-event-time">{item.time}</span></div>) : <div className="agenda-empty"><CalendarDays size={15} /> Nothing booked for {selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}. <Link to="/app/resources">Explore open spaces</Link></div>}</div>
      </section>

      <section className="reservations-table-panel panel">
        <div className="panel-heading table-panel-heading"><div><h2>All bookings <span className="count-badge">{visible.length}</span></h2><p>Your reservation history and upcoming plans</p></div><button className="button button-secondary button-small" onClick={() => { setFilter('All reservations'); setSearch(''); setPage(1) }}><Filter size={15} /> Clear filters</button></div>
        <div className="table-controls"><div className="table-tabs">{filters.map((status) => <button key={status} className={filter === status ? 'table-tab active-tab' : 'table-tab'} onClick={() => applyFilter(status)}>{status}</button>)}</div><label className="table-search"><Search size={15} /><input placeholder="Search bookings..." value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} /></label></div>
        {actionError && <p className="form-error" role="alert">{actionError}</p>}
        {isLoading ? <div className="table-empty" role="status"><CalendarDays size={24} /><b>Loading reservations…</b></div>
          : error ? <div className="table-empty" role="alert"><CalendarDays size={24} /><b>Reservations could not be loaded</b><span>{error}</span></div>
            : pageItems.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>RESOURCE</th><th>DATE & TIME</th><th>BOOKING ID</th><th>STATUS</th><th /></tr></thead><tbody>{pageItems.map((item) => <tr key={item.id}><td><div className="table-resource"><span className="table-resource-icon"><CalendarDays size={16} /></span><span><b>{item.resource}</b><small>{item.location}</small></span></div></td><td><b className="table-date">{item.date}</b><small className="table-subtext">{item.time}</small></td><td><span className="booking-id">{item.id.slice(-8).toUpperCase()}</span></td><td><StatusBadge status={item.status} /></td><td><div className="table-actions">{['Confirmed', 'Pending'].includes(item.status) && <button className="text-button danger-text" onClick={() => setCancelId(item.id)}>Cancel</button>}<Link className="text-button" to={item.resourceId ? `/app/resources/${item.resourceId}` : '/app/resources'}>Details <ArrowRight size={13} /></Link></div></td></tr>)}</tbody></table></div>
              : <div className="table-empty"><CalendarDays size={24} /><b>No reservations here</b><span>Try a different filter or browse available spaces.</span><Link to="/app/resources" className="text-link">Explore resources <ArrowRight size={14} /></Link></div>}
        {pageItems.length > 0 && <div className="table-pagination"><span>Showing <b>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, visible.length)}</b> of <b>{visible.length}</b> reservations</span><div><button className="button button-secondary button-small" disabled={page === 1} onClick={() => setPage((current) => current - 1)}><ArrowLeft size={14} /> Previous</button><button className="button button-secondary button-small" disabled={page === pageCount} onClick={() => setPage((current) => current + 1)}>Next <ArrowRight size={14} /></button></div></div>}
      </section>

      <AnimatePresence>{cancelId && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><motion.div className="confirm-card" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }}><button className="icon-button confirm-close" aria-label="Close dialog" onClick={() => setCancelId(null)}><X size={18} /></button><span className="confirm-icon"><CalendarDays size={20} /></span><h2>Cancel this reservation?</h2><p>This space will be released for other campus members.</p><div className="modal-actions"><button className="button button-secondary" onClick={() => setCancelId(null)}>Keep booking</button><button className="button button-danger" onClick={() => { setActionError(''); void cancelReservation(cancelId).then(() => setCancelId(null)).catch((reason: unknown) => setActionError(reason instanceof Error ? reason.message : 'Reservation could not be cancelled.')) }}>Cancel reservation</button></div></motion.div></motion.div>}</AnimatePresence>
    </motion.div>
  )
}
