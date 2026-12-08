import { AnimatePresence, motion } from 'framer-motion'
import { CalendarDays, Clock3, MapPin, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import axios from 'axios'
import { useQuery } from '@tanstack/react-query'
import type { Resource } from '../../data/campusData'
import { apiClient } from '../../lib/api-client'
import { getApiErrorMessage } from '../../lib/get-api-error-message'

interface AvailabilityResponse {
  data: { available: boolean }
}

export function BookingModal({ resource, onClose, onBook }: {
  resource: Resource
  onClose: () => void
  onBook: (date: string, time: string, duration: number, purpose: string) => Promise<void>
}) {
  const [date, setDate] = useState('')
  const [time, setTime] = useState('10:00')
  const [duration, setDuration] = useState('1')
  const [purpose, setPurpose] = useState('')
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => new Date())
  const startAt = date && time ? new Date(`${date}T${time}:00`) : null
  const endAt = startAt ? new Date(startAt.getTime() + Number(duration) * 60 * 60 * 1000) : null
  const timeIsInFuture = Boolean(startAt && startAt.getTime() > now.getTime())
  const availabilityQuery = useQuery({
    queryKey: ['reservation-availability', resource.id, date, time, duration],
    enabled: Boolean(date && time && timeIsInFuture),
    retry: false,
    queryFn: async () => {
      if (!startAt || !endAt) throw new Error('Choose a reservation date and time.')
      return (await apiClient.get<AvailabilityResponse>('/reservations/availability', {
        params: { resourceId: resource.id, startAt: startAt.toISOString(), endAt: endAt.toISOString() },
      })).data.data
    },
  })
  const minDate = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!availabilityQuery.data?.available) {
      setError('Choose an available time before confirming your reservation.')
      return
    }
    try {
      await onBook(date, time, Number(duration), purpose.trim())
    } catch (requestError) {
      const message = axios.isAxiosError<{ error?: { message?: string } }>(requestError)
        ? requestError.response?.data.error?.message
        : undefined
      setError(message || 'The reservation could not be created. Please try again.')
    }
  }

  return (
    <AnimatePresence>
      <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
        <motion.section className="booking-modal" role="dialog" aria-modal="true" aria-labelledby="booking-title" initial={{ opacity: 0, y: 18, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}>
          <div className="modal-heading"><div><p className="eyebrow">NEW RESERVATION</p><h2 id="booking-title">Book this space</h2></div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} /></button></div>
          <div className="booking-resource-summary">{resource.image && <img src={resource.image} alt="" />}<div><b>{resource.name}</b><span><MapPin size={13} />{resource.building}</span></div></div>
          <form onSubmit={submit} className="booking-form">
            <label>Date<div className="input-icon"><CalendarDays size={16} /><input type="date" required min={minDate} value={date} onChange={(event) => { setDate(event.target.value); setError(''); setNow(new Date()) }} /></div></label>
            <div className="booking-row"><label>Start time<div className="input-icon"><Clock3 size={16} /><input type="time" required step={900} value={time} onChange={(event) => { setTime(event.target.value); setError(''); setNow(new Date()) }} /></div></label><label>Duration<select value={duration} onChange={(event) => { setDuration(event.target.value); setError(''); setNow(new Date()) }}><option value="1">1 hour</option><option value="2">2 hours</option><option value="3">3 hours</option></select></label></div>
            <label>Purpose<input required minLength={5} maxLength={500} value={purpose} onChange={(event) => setPurpose(event.target.value)} placeholder="What will this space be used for?" /></label>
            {date && time && !timeIsInFuture && <p className="form-error" role="alert">Choose a future start time.</p>}
            {date && timeIsInFuture && availabilityQuery.isPending && <p className="booking-policy" role="status">Checking availability…</p>}
            {date && timeIsInFuture && availabilityQuery.isError && <p className="form-error" role="alert">{getApiErrorMessage(availabilityQuery.error)} <button type="button" className="text-link" onClick={() => void availabilityQuery.refetch()}>Retry</button></p>}
            {availabilityQuery.data && <p className={availabilityQuery.data.available ? 'booking-policy' : 'form-error'} role={availabilityQuery.data.available ? 'status' : 'alert'}>{availabilityQuery.data.available ? 'This time is available.' : 'This resource is already reserved for part of that time.'}</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <p className="booking-policy">By booking, you agree to leave the space ready for the next group.</p>
            <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary" disabled={!availabilityQuery.data?.available || availabilityQuery.isPending || availabilityQuery.isError}>Confirm booking</button></div>
          </form>
        </motion.section>
      </motion.div>
    </AnimatePresence>
  )
}
