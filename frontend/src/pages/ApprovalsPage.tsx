import { motion } from 'framer-motion'
import { Check, CheckCheck, Search, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { PageHeader } from '../components/ui/PageHeader'
import { StatusBadge } from '../components/ui/StatusBadge'
import { apiClient } from '../lib/api-client'
import { useAuth } from '../contexts/useAuth'

interface StudentApplication {
  _id: string
  name: string
  email: string
  registerNumber?: string
  academicYear?: number
  departmentId?: { name?: string; code?: string } | null
  createdAt: string
}

interface ApprovalResponse {
  data: StudentApplication[]
  pagination: { page: number; pageSize: number; total: number; pages: number }
}

export function ApprovalsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string[]>([])
  const [rejectIds, setRejectIds] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const applicationsQuery = useQuery({
    queryKey: ['approvals', page, search],
    queryFn: async () => (await apiClient.get<ApprovalResponse>('/approvals', {
      params: { page, pageSize: 25, search: search.trim() || undefined },
    })).data,
  })
  const applications = applicationsQuery.data?.data ?? []

  async function submitDecision(ids: string[], decision: 'APPROVE' | 'REJECT', rejectionReason?: string) {
    setWorking(true)
    setError('')
    try {
      if (ids.length > 1) {
        await apiClient.post('/approvals/bulk', { userIds: ids, decision, ...(rejectionReason ? { reason: rejectionReason } : {}) })
      } else {
        await apiClient.post(`/approvals/${encodeURIComponent(ids[0]!)}`, {
          decision,
          ...(rejectionReason ? { reason: rejectionReason } : {}),
        })
      }
      setSelected([])
      setRejectIds([])
      setReason('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['approvals'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ])
    } catch (requestError) {
      const message = axios.isAxiosError<{ error?: { message?: string } }>(requestError)
        ? requestError.response?.data.error?.message
        : undefined
      setError(message || 'The application decision could not be saved.')
    } finally {
      setWorking(false)
    }
  }

  function reject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submitDecision(rejectIds, 'REJECT', reason.trim())
  }

  const allVisibleSelected = applications.length > 0 && applications.every((item) => selected.includes(item._id))

  return (
    <motion.div className="management-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <PageHeader eyebrow="STUDENT SERVICES" title="Student applications" description={`Review requests assigned to ${user?.role === 'admin' ? 'your campus' : 'your authorized departments'}.`} />
      {error && <p className="form-error" role="alert">{error}</p>}
      <section className="panel management-table-panel">
        <div className="management-toolbar">
          <div><h2>Pending applications <span className="count-badge">{applicationsQuery.data?.pagination.total ?? 0}</span></h2><p>Only applications in your authorized campus and department scope appear here.</p></div>
          <label className="table-search"><Search size={15} /><input placeholder="Search applicants..." value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} /></label>
        </div>
        {selected.length > 0 && <div className="modal-actions"><span>{selected.length} selected</span><button className="button button-secondary" disabled={working} onClick={() => setRejectIds(selected)}>Reject selected</button><button className="button button-primary" disabled={working} onClick={() => void submitDecision(selected, 'APPROVE')}><CheckCheck size={15} /> Approve selected</button></div>}
        {applicationsQuery.isPending ? <div className="table-empty" role="status">Loading student requests…</div>
          : applicationsQuery.isError ? <div className="table-empty" role="alert">Applications could not be loaded. <button className="text-link" onClick={() => void applicationsQuery.refetch()}>Try again</button></div>
            : applications.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th><input type="checkbox" aria-label="Select all visible applications" checked={allVisibleSelected} onChange={(event) => setSelected(event.target.checked ? [...new Set([...selected, ...applications.map((item) => item._id)])] : selected.filter((id) => !applications.some((item) => item._id === id)))} /></th><th>APPLICANT</th><th>REGISTER NUMBER</th><th>DEPARTMENT</th><th>YEAR</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{applications.map((item) => <tr key={item._id}><td><input type="checkbox" aria-label={`Select ${item.name}`} checked={selected.includes(item._id)} onChange={(event) => setSelected(event.target.checked ? [...selected, item._id] : selected.filter((id) => id !== item._id))} /></td><td><div className="table-resource"><span><b>{item.name}</b><small>{item.email}</small></span></div></td><td>{item.registerNumber ?? '—'}</td><td>{item.departmentId?.name ?? '—'}</td><td>{item.academicYear ?? '—'}</td><td><StatusBadge status="Pending" /></td><td><div className="table-actions"><button className="text-button" disabled={working} onClick={() => void submitDecision([item._id], 'APPROVE')}><Check size={14} /> Approve</button><button className="text-button danger-text" disabled={working} onClick={() => setRejectIds([item._id])}>Reject <X size={14} /></button></div></td></tr>)}</tbody></table></div>
              : <div className="table-empty"><b>{search.trim() ? 'No matching applications' : 'No pending applications'}</b><span>{search.trim() ? 'Try another name, email or register number.' : 'Requests will appear here when students register.'}</span></div>}
        {applicationsQuery.data && applicationsQuery.data.pagination.pages > 1 && <div className="table-pagination"><span>Page {page} of {applicationsQuery.data.pagination.pages}</span><div><button className="button button-secondary button-small" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button className="button button-secondary button-small" disabled={page >= applicationsQuery.data!.pagination.pages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>}
      </section>
      {rejectIds.length > 0 && <div className="modal-backdrop"><section className="booking-modal admin-modal" role="dialog" aria-modal="true" aria-labelledby="reject-title"><div className="modal-heading"><div><p className="eyebrow">APPLICATION DECISION</p><h2 id="reject-title">Reject {rejectIds.length === 1 ? 'application' : `${rejectIds.length} applications`}</h2></div><button className="icon-button" aria-label="Close dialog" onClick={() => { setRejectIds([]); setReason('') }}><X size={19} /></button></div><form className="booking-form" onSubmit={reject}><label>Reason for rejection<textarea required minLength={5} maxLength={1000} rows={4} value={reason} onChange={(event) => setReason(event.target.value)} /></label><div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => { setRejectIds([]); setReason('') }}>Cancel</button><button type="submit" className="button button-danger" disabled={working}>Confirm rejection</button></div></form></section></div>}
    </motion.div>
  )
}
