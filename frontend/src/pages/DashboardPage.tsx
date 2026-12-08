import { motion } from 'framer-motion'
import {
  ArrowRight, ArrowUpRight, CalendarCheck2, CalendarPlus, Clock3, MoreHorizontal,
  Plus, Users, WalletCards,
} from 'lucide-react'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/useAuth'
import { PageHeader } from '../components/ui/PageHeader'
import { StatusBadge } from '../components/ui/StatusBadge'
import { apiClient } from '../lib/api-client'

interface DashboardResponse {
  data: {
    role: string
    campusName?: string
    metrics: Record<string, number>
    chart: Array<{ day: string; bookings: number }>
    upcoming: Array<{
      _id: string
      startAt: string
      endAt: string
      status: string
      resourceId: { name?: string; buildingId?: { name?: string; code?: string }; roomNumber?: string } | null
    }>
    activity: Array<{ id: string; action: string; when: string }>
  }
}

export function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [range, setRange] = useState<'week' | 'month'>('week')
  const dashboardQuery = useQuery({
    queryKey: ['dashboard', range],
    queryFn: async () => (await apiClient.get<DashboardResponse>('/dashboard/overview', { params: { range } })).data.data,
  })
  const data = dashboardQuery.data
  const isAdmin = user?.role === 'admin'
  const isFaculty = user?.role === 'faculty'
  const firstName = user?.name.split(' ')[0] || 'there'
  const greeting = isAdmin ? 'Your campus at a glance.' : isFaculty ? 'Ready for a productive day?' : 'Let’s make today count.'
  const metrics = isAdmin
    ? [
        { title: 'Active resources', value: data?.metrics.activeResources ?? 0, icon: WalletCards, tone: 'lavender' },
        { title: 'Reservations today', value: data?.metrics.reservationsToday ?? 0, icon: CalendarCheck2, tone: 'mint' },
        { title: 'Campus members', value: data?.metrics.campusMembers ?? 0, icon: Users, tone: 'peach' },
      ]
    : [
        { title: 'Bookings this month', value: data?.metrics.bookingsThisMonth ?? 0, icon: CalendarCheck2, tone: 'lavender' },
        { title: 'Hours booked', value: data?.metrics.hoursThisMonth ?? 0, icon: Clock3, tone: 'mint' },
        { title: isFaculty ? 'Pending applications' : 'Open resources', value: isFaculty ? data?.metrics.pendingApplications ?? 0 : data?.metrics.availableSpaces ?? 0, icon: isFaculty ? Users : WalletCards, tone: 'peach' },
      ]
  const upcoming = data?.upcoming ?? []

  return (
    <motion.div className="dashboard-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <PageHeader eyebrow={new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()} title={greeting} description={`Good morning, ${firstName}. Here's what's happening across ${user?.campus.name ?? 'your campus'}.`} actions={<Link to="/app/resources" className="button button-primary"><Plus size={16} /> New reservation</Link>} />
      {dashboardQuery.isError && <div className="form-error" role="alert">Dashboard information could not be loaded. <button className="text-link" onClick={() => void dashboardQuery.refetch()}>Try again</button></div>}
      <section className="metric-grid">
        {metrics.map(({ title, value, icon: Icon, tone }, index) => <motion.article key={title} className="metric-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .06 }}><div className="metric-top"><span>{title}</span><span className={`metric-icon ${tone}`}><Icon size={18} /></span></div><div className="metric-value">{dashboardQuery.isPending ? '—' : value}</div><div className="metric-foot"><span>{dashboardQuery.isPending ? 'Loading campus data…' : 'Live campus data'}</span></div></motion.article>)}
      </section>
      <section className="dashboard-columns">
        <article className="panel usage-panel">
          <div className="panel-heading"><div><h2>{isAdmin ? 'Campus activity' : 'Your booking activity'}</h2><p>Reservations recorded for this campus</p></div><label className="sr-only" htmlFor="chart-range">Chart time range</label><select className="select-button" id="chart-range" value={range} onChange={(event) => setRange(event.target.value as 'week' | 'month')}><option value="week">This week</option><option value="month">This month</option></select></div>
          <div className="chart-legend"><span><i className="legend-dot primary" />Reservations</span></div>
          <div className="chart-wrap">
            {dashboardQuery.isPending ? <div className="empty-state" role="status">Loading reservation activity…</div>
              : !data?.chart.length ? <div className="empty-state">No reservation activity for this period yet.</div>
                : <ResponsiveContainer width="100%" height="100%"><AreaChart data={data.chart} margin={{ top: 10, right: 4, left: -20, bottom: 0 }}><defs><linearGradient id="bookingsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5068dc" stopOpacity={.2} /><stop offset="100%" stopColor="#5068dc" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 5" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} dy={10} /><YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} allowDecimals={false} /><Tooltip contentStyle={{ borderRadius: 12, border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--text)' }} /><Area type="monotone" dataKey="bookings" name="Reservations" stroke="#586bdf" strokeWidth={2.5} fill="url(#bookingsFill)" /></AreaChart></ResponsiveContainer>}
          </div>
        </article>
        <article className="panel upcoming-panel">
          <div className="panel-heading"><div><h2>Coming up</h2><p>Your next campus reservations</p></div><Link to="/app/reservations" className="icon-button" aria-label="View all reservations"><MoreHorizontal size={19} /></Link></div>
          {dashboardQuery.isPending ? <div className="empty-state" role="status">Loading reservations…</div> : upcoming.length ? <div className="upcoming-list">{upcoming.map((item) => {
            const start = new Date(item.startAt)
            const end = new Date(item.endAt)
            const resource = item.resourceId
            const status = item.status.toLowerCase()
            const badge = status === 'confirmed' ? 'Confirmed' : status === 'pending' ? 'Pending' : status === 'completed' ? 'Completed' : status === 'rejected' ? 'Rejected' : 'Cancelled'
            return <div className="upcoming-item" key={item._id}><div className="date-tile"><b>{start.getDate()}</b><small>{start.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}</small></div><div className="upcoming-info"><b>{resource?.name ?? 'Campus resource'}</b><span>{start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} – {end.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span><small>{[resource?.buildingId?.name, resource?.buildingId?.code, resource?.roomNumber].filter(Boolean).join(' · ')}</small></div><StatusBadge status={badge} /></div>
          })}</div> : <div className="empty-state">No upcoming reservations.</div>}
          <Link to="/app/reservations" className="panel-link">View all reservations <ArrowRight size={15} /></Link>
        </article>
      </section>
      <section className="dashboard-columns lower-columns">
        <article className="panel activity-panel">
          <div className="panel-heading"><div><h2>{isAdmin ? 'Recent campus reservations' : 'Recent activity'}</h2><p>Latest activity recorded in your campus</p></div><button className="icon-button" aria-label="View all activity" onClick={() => navigate('/app/notifications')}><MoreHorizontal size={19} /></button></div>
          {dashboardQuery.isPending ? <div className="empty-state" role="status">Loading activity…</div> : data?.activity.length ? <div className="activity-list">{data.activity.map((item) => <div className="activity-item" key={item.id}><span className="activity-avatar violet">CS</span><div><p>{item.action}</p><small>{new Date(item.when).toLocaleString()}</small></div><ArrowUpRight size={15} className="activity-arrow" /></div>)}</div> : <div className="empty-state">No recent activity to show.</div>}
        </article>
        <article className="panel quick-panel"><div className="panel-heading"><div><h2>Make it happen</h2><p>Shortcuts for your day</p></div></div><Link to="/app/resources" className="quick-action"><span className="quick-icon lavender"><CalendarPlus size={18} /></span><span><b>Book a space</b><small>Find your next place to work</small></span><ArrowRight size={15} /></Link><Link to="/app/resources" className="quick-action"><span className="quick-icon mint"><ArrowUpRight size={18} /></span><span><b>Explore resources</b><small>Discover somewhere new</small></span><ArrowRight size={15} /></Link><div className="availability-note"><span className="availability-dot" /><div><b>{dashboardQuery.isPending ? 'Checking availability…' : `${data?.metrics.availableSpaces ?? data?.metrics.activeResources ?? 0} spaces currently available`}</b><small>Based on your campus resource directory</small></div></div></article>
      </section>
    </motion.div>
  )
}
