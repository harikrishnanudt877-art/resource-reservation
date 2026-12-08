import { motion } from 'framer-motion'
import { Bell, CalendarCheck2, Check, CheckCheck, CircleHelp, Info, Settings, ShieldAlert } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { usePreferences } from '../contexts/usePreferences'
import { PageHeader } from '../components/ui/PageHeader'
import { apiClient } from '../lib/api-client'
import { useState } from 'react'

interface ApiNotification {
  _id: string
  title: string
  message: string
  type: string
  createdAt: string
  readAt?: string
}

const icons = {
  booking: CalendarCheck2,
  reminder: Bell,
  update: Info,
  alert: ShieldAlert,
}

function getIcon(type: string) {
  if (type.startsWith('APPLICATION_') || type === 'ACCOUNT_SUSPENDED') return icons.alert
  if (type.startsWith('RESERVATION_')) return icons.booking
  return icons.update
}

export function NotificationsPage() {
  const queryClient = useQueryClient()
  const { preferences, savePreferences } = usePreferences()
  const [actionError, setActionError] = useState('')
  const noticesQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await apiClient.get<{ data: ApiNotification[]; unread: number }>('/notifications?pageSize=100')).data,
  })
  const notices = noticesQuery.data?.data ?? []
  const unread = notices.filter((notice) => !notice.readAt).length

  async function markAllRead() {
    setActionError('')
    try {
      await apiClient.post('/notifications/read-all')
      await queryClient.invalidateQueries({ queryKey: ['notifications'] })
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Notifications could not be updated.')
    }
  }

  async function markRead(id: string) {
    setActionError('')
    try {
      await apiClient.patch(`/notifications/${encodeURIComponent(id)}/read`)
      await queryClient.invalidateQueries({ queryKey: ['notifications'] })
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Notification could not be updated.')
    }
  }

  return (
    <motion.div className="notifications-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <PageHeader eyebrow="STAY IN THE LOOP" title="Notifications" description="The little updates that help your campus day run smoothly." actions={<button className="button button-secondary" onClick={() => void markAllRead()} disabled={!unread}><CheckCheck size={16} /> Mark all as read</button>} />
      {actionError && <p className="form-error" role="alert">{actionError}</p>}
      <div className="notifications-layout">
        <section className="panel notifications-list"><div className="panel-heading"><div><h2>Your inbox <span className="count-badge">{noticesQuery.data?.unread ?? 0} new</span></h2><p>Updates from your campus account</p></div></div>
          {noticesQuery.isPending ? <div className="table-empty" role="status"><Bell size={24} /><b>Loading notifications…</b></div>
            : noticesQuery.isError ? <div className="table-empty" role="alert"><Bell size={24} /><b>Notifications could not be loaded</b><button className="text-link" onClick={() => void noticesQuery.refetch()}>Try again</button></div>
              : notices.length ? notices.map((notice) => {
                const Icon = getIcon(notice.type)
                return <article className={`notification-item ${notice.readAt ? '' : 'notification-unread'}`} key={notice._id}><span className={`notification-icon notice-${notice.type.startsWith('APPLICATION_') ? 'alert' : notice.type.startsWith('RESERVATION_') ? 'booking' : 'update'}`}><Icon size={18} /></span><div className="notification-content"><div className="notification-title"><b>{notice.title}</b>{!notice.readAt && <i />}</div><p>{notice.message}</p><small>{new Date(notice.createdAt).toLocaleString()}</small></div>{!notice.readAt && <button className="notification-read-toggle" aria-label="Mark read" onClick={() => void markRead(notice._id)}><Check size={14} /> Mark read</button>}</article>
              }) : <div className="table-empty"><Bell size={24} /><b>You’re all caught up</b><span>New campus updates will show up here.</span></div>}
        </section>
        <aside className="panel notification-settings"><span className="notification-settings-icon"><Settings size={19} /></span><h2>Make it yours</h2><p>Choose the updates you’d like to see in your inbox.</p><label><span><b>Booking updates</b><small>Confirmations and changes</small></span><input type="checkbox" checked={preferences.bookingUpdates} onChange={(event) => savePreferences({ ...preferences, bookingUpdates: event.target.checked })} /></label><label><span><b>Reservation reminders</b><small>Know when it’s time to go</small></span><input type="checkbox" checked={preferences.reservationReminders} onChange={(event) => savePreferences({ ...preferences, reservationReminders: event.target.checked })} /></label><label><span><b>Campus announcements</b><small>News and space updates</small></span><input type="checkbox" checked={preferences.campusAnnouncements} onChange={(event) => savePreferences({ ...preferences, campusAnnouncements: event.target.checked })} /></label><Link to="/app/settings?tab=preferences" className="text-link">Notification preferences <CircleHelp size={15} /></Link></aside>
      </div>
    </motion.div>
  )
}
