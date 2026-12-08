import { motion } from 'framer-motion'
import { Bell, Download, FileClock, Save, Settings, CalendarDays } from 'lucide-react'
import axios from 'axios'
import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { PageHeader } from '../components/ui/PageHeader'
import { StatusBadge } from '../components/ui/StatusBadge'
import { apiClient } from '../lib/api-client'

type AdminMode = 'reservations' | 'audit' | 'notifications' | 'settings'
interface PageResult<T> {
  data: T[]
  pagination: { page: number; pageSize: number; total: number; pages: number }
}
interface AdminReservation {
  _id: string
  purpose: string
  startAt: string
  endAt: string
  status: string
  resourceId: { name?: string; buildingId?: { name?: string } } | null
  userId: { name?: string; email?: string } | null
}
interface AuditRecord {
  _id: string
  actorId?: { name?: string; email?: string } | string
  action: string
  targetType: string
  targetId: string
  metadata: Record<string, unknown>
  createdAt: string
}
interface CampusSettings {
  registrationOpen: boolean
  reservationPolicy: { maxAdvanceDays: number; maxDurationMinutes: number; requireApproval: boolean }
}
const defaultToDate = new Date().toISOString().slice(0, 10)
const defaultFromDate = new Date(new Date().getTime() - 30 * 86400000).toISOString().slice(0, 10)

function messageOf(error: unknown) {
  return axios.isAxiosError<{ error?: { message?: string } }>(error)
    ? error.response?.data.error?.message ?? 'The request could not be completed.'
    : error instanceof Error ? error.message : 'The request could not be completed.'
}

export function AdminOperationsPage({ mode }: { mode: AdminMode }) {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const [settingsDraft, setSettingsDraft] = useState<{
    registrationOpen?: boolean
    reservationPolicy?: Partial<CampusSettings['reservationPolicy']>
  }>({})
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [roles, setRoles] = useState<string[]>(['STUDENT'])
  const [fromDate, setFromDate] = useState(defaultFromDate)
  const [toDate, setToDate] = useState(defaultToDate)

  const reservationsQuery = useQuery({
    queryKey: ['admin', 'reservations', page],
    enabled: mode === 'reservations',
    queryFn: async () => (await apiClient.get<PageResult<AdminReservation>>('/admin/reservations', { params: { page, pageSize: 20 } })).data,
  })
  const auditQuery = useQuery({
    queryKey: ['admin', 'audit', page],
    enabled: mode === 'audit',
    queryFn: async () => (await apiClient.get<PageResult<AuditRecord>>('/admin/audit-logs', { params: { page, pageSize: 20 } })).data,
  })
  const notificationsQuery = useQuery({
    queryKey: ['admin', 'notifications', page],
    enabled: mode === 'notifications',
    queryFn: async () => (await apiClient.get<PageResult<AuditRecord>>('/admin/notifications', { params: { page, pageSize: 20 } })).data,
  })
  const settingsQuery = useQuery({
    queryKey: ['admin', 'settings'],
    enabled: mode === 'settings',
    queryFn: async () => (await apiClient.get<{ data: CampusSettings }>('/admin/settings')).data.data,
  })

  const registrationOpen = settingsDraft.registrationOpen ?? settingsQuery.data?.registrationOpen ?? true
  const maxAdvanceDays = settingsDraft.reservationPolicy?.maxAdvanceDays ?? settingsQuery.data?.reservationPolicy.maxAdvanceDays ?? 30
  const maxDurationMinutes = settingsDraft.reservationPolicy?.maxDurationMinutes ?? settingsQuery.data?.reservationPolicy.maxDurationMinutes ?? 240
  const requireApproval = settingsDraft.reservationPolicy?.requireApproval ?? settingsQuery.data?.reservationPolicy.requireApproval ?? false

  async function updateReservation(id: string, status: 'CONFIRMED' | 'REJECTED' | 'CANCELLED') {
    setWorking(true)
    setError('')
    try {
      await apiClient.patch(`/admin/reservations/${encodeURIComponent(id)}`, { status })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'reservations'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ])
    } catch (requestError) {
      setError(messageOf(requestError))
    } finally {
      setWorking(false)
    }
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setWorking(true)
    setError('')
    try {
      await apiClient.patch('/admin/settings', {
        registrationOpen,
        reservationPolicy: {
          maxAdvanceDays,
          maxDurationMinutes,
          requireApproval,
        },
      })
      await queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] })
    } catch (requestError) {
      setError(messageOf(requestError))
    } finally {
      setWorking(false)
    }
  }

  async function broadcast(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setWorking(true)
    setError('')
    setStatusMessage('')
    try {
      const response = await apiClient.post<{ data: { sent: number } }>('/admin/notifications', { title, message, roles })
      setStatusMessage(`Notification sent to ${response.data.data.sent} eligible campus members.`)
      setTitle('')
      setMessage('')
      await queryClient.invalidateQueries({ queryKey: ['admin', 'notifications'] })
    } catch (requestError) {
      setError(messageOf(requestError))
    } finally {
      setWorking(false)
    }
  }

  async function exportCsv() {
    setWorking(true)
    setError('')
    try {
      const response = await apiClient.get<Blob>('/admin/reports/reservations.csv', {
        params: { from: new Date(`${fromDate}T00:00:00.000Z`).toISOString(), to: new Date(`${toDate}T23:59:59.999Z`).toISOString() },
        responseType: 'blob',
      })
      const url = URL.createObjectURL(response.data)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'campussphere-reservations.csv'
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (requestError) {
      setError(messageOf(requestError))
    } finally {
      setWorking(false)
    }
  }

  const titleByMode = {
    reservations: ['RESERVATION OPERATIONS', 'Reservation management', 'Review requests and export campus booking reports.'],
    audit: ['CAMPUS GOVERNANCE', 'Audit logs', 'Review the immutable record of administrative actions.'],
    notifications: ['CAMPUS COMMUNICATIONS', 'Notifications', 'Publish in-app announcements to selected campus roles.'],
    settings: ['CAMPUS CONFIGURATION', 'Campus settings', 'Configure registration and reservation policies for this campus.'],
  }[mode]
  const records = mode === 'reservations' ? reservationsQuery.data : mode === 'audit' ? auditQuery.data : notificationsQuery.data

  return (
    <motion.div className="management-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <PageHeader eyebrow={titleByMode[0]} title={titleByMode[1]} description={titleByMode[2]} />
      {error && <p className="form-error" role="alert">{error}</p>}
      {mode === 'reservations' && <><section className="panel management-table-panel"><div className="management-toolbar"><div><h2>Campus reservations</h2><p>Review and update reservation status.</p></div><div className="table-actions"><label>From <input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label><label>To <input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label><button className="button button-secondary button-small" disabled={working} onClick={() => void exportCsv()}><Download size={15} /> Export CSV</button></div></div>{reservationsQuery.isPending ? <div className="table-empty" role="status">Loading reservations…</div> : reservationsQuery.isError ? <div className="table-empty" role="alert">Reservations could not be loaded.</div> : reservationsQuery.data?.data.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>RESOURCE</th><th>REQUESTER</th><th>TIME</th><th>PURPOSE</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{reservationsQuery.data.data.map((item) => <tr key={item._id}><td><b>{item.resourceId?.name ?? 'Unknown resource'}</b><small>{item.resourceId?.buildingId?.name ?? ''}</small></td><td><b>{item.userId?.name ?? 'Unknown user'}</b><small>{item.userId?.email ?? ''}</small></td><td>{new Date(item.startAt).toLocaleString()}<small>to {new Date(item.endAt).toLocaleTimeString()}</small></td><td>{item.purpose}</td><td><StatusBadge status={item.status === 'CONFIRMED' ? 'Confirmed' : item.status === 'PENDING' ? 'Pending' : item.status === 'COMPLETED' ? 'Completed' : item.status === 'REJECTED' ? 'Rejected' : 'Cancelled'} /></td><td>{item.status === 'PENDING' ? <div className="table-actions"><button className="text-button" disabled={working} onClick={() => void updateReservation(item._id, 'CONFIRMED')}>Approve</button><button className="text-button danger-text" disabled={working} onClick={() => void updateReservation(item._id, 'REJECTED')}>Reject</button></div> : item.status === 'CONFIRMED' && <button className="text-button danger-text" disabled={working} onClick={() => void updateReservation(item._id, 'CANCELLED')}>Cancel</button>}</td></tr>)}</tbody></table></div> : <div className="table-empty"><CalendarDays size={24} /><b>No campus reservations</b></div>}</section><Pagination records={records} page={page} setPage={setPage} /></>}
      {mode === 'audit' && <><section className="panel management-table-panel"><div className="panel-heading"><div><h2><FileClock size={18} /> Administrative activity</h2><p>Audit entries are append-only and scoped to your campus.</p></div></div>{auditQuery.isPending ? <div className="table-empty" role="status">Loading audit records…</div> : auditQuery.isError ? <div className="table-empty" role="alert">Audit logs could not be loaded.</div> : auditQuery.data?.data.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>WHEN</th><th>ACTOR</th><th>ACTION</th><th>TARGET</th><th>DETAILS</th></tr></thead><tbody>{auditQuery.data.data.map((item) => <tr key={item._id}><td>{new Date(item.createdAt).toLocaleString()}</td><td>{typeof item.actorId === 'object' ? item.actorId?.name ?? item.actorId?.email ?? 'Unavailable' : item.actorId ?? 'Unavailable'}</td><td>{item.action}</td><td>{item.targetType} · {item.targetId}</td><td>{JSON.stringify(item.metadata)}</td></tr>)}</tbody></table></div> : <div className="table-empty"><FileClock size={24} /><b>No audit activity recorded</b></div>}</section><Pagination records={records} page={page} setPage={setPage} /></>}
      {mode === 'notifications' && <div className="settings-grid"><section className="panel preference-panel"><div className="panel-heading"><div><h2><Bell size={18} /> New campus announcement</h2><p>Creates an in-app notification for active members who have announcements enabled.</p></div></div><form className="booking-form" onSubmit={(event) => void broadcast(event)}><label>Title<input required minLength={3} maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} /></label><label>Message<textarea required minLength={5} maxLength={1000} rows={4} value={message} onChange={(event) => setMessage(event.target.value)} /></label><fieldset><legend>Recipient roles</legend>{[['STUDENT', 'Students'], ['FACULTY', 'Faculty'], ['ADMIN', 'Administrators']].map(([value, label]) => <label key={value}><input type="checkbox" checked={roles.includes(value!)} onChange={(event) => setRoles(event.target.checked ? [...roles, value!] : roles.filter((role) => role !== value))} /> {label}</label>)}</fieldset>{statusMessage && <p role="status">{statusMessage}</p>}<button className="button button-primary" type="submit" disabled={working || !roles.length}>Send announcement</button></form></section><section className="panel management-table-panel"><div className="panel-heading"><div><h2>Recent broadcasts</h2><p>Delivery counts are recorded in the audit log.</p></div></div>{notificationsQuery.isPending ? <div className="table-empty" role="status">Loading broadcasts…</div> : notificationsQuery.isError ? <div className="table-empty" role="alert">Broadcast history could not be loaded.</div> : notificationsQuery.data?.data.length ? notificationsQuery.data.data.map((item) => <article className="notification-item" key={item._id}><div className="notification-content"><b>{String(item.metadata.title ?? 'Campus announcement')}</b><p>{String(item.metadata.recipients ?? 0)} recipients · roles {JSON.stringify(item.metadata.roles ?? [])}</p><small>{new Date(item.createdAt).toLocaleString()}</small></div></article>) : <div className="table-empty">No announcements yet.</div>}</section></div>}
      {mode === 'settings' && <section className="panel preference-panel"><div className="panel-heading"><div><h2><Settings size={18} /> Reservation and registration policies</h2><p>Changes apply campus-wide immediately.</p></div></div>{settingsQuery.isPending ? <div className="table-empty" role="status">Loading campus settings…</div> : settingsQuery.isError ? <div className="table-empty" role="alert">Campus settings could not be loaded.</div> : <form className="booking-form" onSubmit={(event) => void saveSettings(event)}><label className="preference-row"><span><b>Accept student registrations</b><small>New student submissions start in pending status.</small></span><input type="checkbox" checked={registrationOpen} onChange={(event) => setSettingsDraft((draft) => ({ ...draft, registrationOpen: event.target.checked }))} /></label><label>Maximum advance booking days<input required type="number" min="1" max="365" value={maxAdvanceDays} onChange={(event) => setSettingsDraft((draft) => ({ ...draft, reservationPolicy: { ...draft.reservationPolicy, maxAdvanceDays: Number(event.target.value) } }))} /></label><label>Maximum reservation duration in minutes<input required type="number" min="15" max="1440" value={maxDurationMinutes} onChange={(event) => setSettingsDraft((draft) => ({ ...draft, reservationPolicy: { ...draft.reservationPolicy, maxDurationMinutes: Number(event.target.value) } }))} /></label><label className="preference-row"><span><b>Require staff approval</b><small>New bookings remain pending until an administrator reviews them.</small></span><input type="checkbox" checked={requireApproval} onChange={(event) => setSettingsDraft((draft) => ({ ...draft, reservationPolicy: { ...draft.reservationPolicy, requireApproval: event.target.checked } }))} /></label><button className="button button-primary" type="submit" disabled={working}><Save size={15} /> Save campus policies</button></form>}</section>}
    </motion.div>
  )
}

function Pagination({ records, page, setPage }: {
  records: PageResult<unknown> | undefined
  page: number
  setPage: (update: (current: number) => number) => void
}) {
  if (!records || records.pagination.pages <= 1) return null
  return <div className="table-pagination"><span>Page {page} of {records.pagination.pages}</span><div><button className="button button-secondary button-small" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button className="button button-secondary button-small" disabled={page >= records.pagination.pages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>
}
