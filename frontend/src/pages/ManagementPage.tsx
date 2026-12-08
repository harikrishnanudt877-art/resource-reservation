import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDownUp, ArrowRight, Building2, Check, ChevronLeft, ChevronRight, Plus, Search, Shield, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { PageHeader } from '../components/ui/PageHeader'
import { StatusBadge } from '../components/ui/StatusBadge'
import { toResource, type Resource } from '../data/campusData'
import { apiClient } from '../lib/api-client'
import type { UserRole } from '../contexts/auth-context'

interface PageResult<T> {
  data: T[]
  pagination: { page: number; pageSize: number; total: number; pages: number }
}
interface BuildingOption {
  _id: string
  name: string
  code: string
}
interface DepartmentOption {
  _id: string
  name: string
  code: string
}
interface ApiUser {
  _id: string
  name: string
  email: string
  role: UserRole
  status: string
  departmentId?: { name?: string; code?: string } | null
}

function messageOf(error: unknown): string {
  if (axios.isAxiosError<{ error?: { message?: string } }>(error)) {
    return error.response?.data.error?.message ?? 'The request could not be completed.'
  }
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

export function ManagementPage({ mode }: { mode: 'resources' | 'users' }) {
  const isResources = mode === 'resources'
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [resourceName, setResourceName] = useState('')
  const [resourceCategory, setResourceCategory] = useState('')
  const [resourceBuilding, setResourceBuilding] = useState('')
  const [resourceCapacity, setResourceCapacity] = useState('12')
  const [memberName, setMemberName] = useState('')
  const [memberEmail, setMemberEmail] = useState('')
  const [departmentIds, setDepartmentIds] = useState<string[]>([])
  const [canApproveStudents, setCanApproveStudents] = useState(true)
  const [invitationToken, setInvitationToken] = useState('')
  const [workingId, setWorkingId] = useState('')

  const resourceQuery = useQuery({
    queryKey: ['admin', 'resources', page, search],
    enabled: isResources,
    queryFn: async () => {
      const response = await apiClient.get<PageResult<Parameters<typeof toResource>[0]>>('/admin/resources', {
        params: { page, pageSize: 10, search: search.trim() || undefined },
      })
      return { ...response.data, data: response.data.data.map(toResource) }
    },
  })
  const usersQuery = useQuery({
    queryKey: ['admin', 'users', page, search],
    enabled: !isResources,
    queryFn: async () => (await apiClient.get<PageResult<ApiUser>>('/admin/users', {
      params: { page, pageSize: 10, search: search.trim() || undefined },
    })).data,
  })
  const buildingQuery = useQuery({
    queryKey: ['admin', 'buildings'],
    enabled: isResources && modalOpen,
    queryFn: async () => (await apiClient.get<{ data: BuildingOption[] }>('/admin/buildings')).data.data,
  })
  const departmentQuery = useQuery({
    queryKey: ['admin', 'departments'],
    enabled: !isResources && modalOpen,
    queryFn: async () => (await apiClient.get<{ data: DepartmentOption[] }>('/admin/departments')).data.data,
  })

  const resources: Resource[] = resourceQuery.data?.data ?? []
  const users = usersQuery.data?.data ?? []
  const total = isResources ? resourceQuery.data?.pagination.total ?? 0 : usersQuery.data?.pagination.total ?? 0
  const pages = isResources ? resourceQuery.data?.pagination.pages ?? 1 : usersQuery.data?.pagination.pages ?? 1
  const activeCount = isResources
    ? resources.filter((item) => item.status === 'Available').length
    : users.filter((item) => item.status === 'ACTIVE').length
  const attentionCount = isResources
    ? resources.filter((item) => item.status === 'Maintenance').length
    : users.filter((item) => item.status === 'PENDING').length
  const loading = isResources ? resourceQuery.isPending : usersQuery.isPending
  const loadError = isResources ? resourceQuery.error : usersQuery.error

  function showNotice(value: string) {
    setNotice(value)
    window.setTimeout(() => setNotice(''), 3500)
  }

  async function createResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    try {
      await apiClient.post('/admin/resources', {
        name: resourceName.trim(),
        category: resourceCategory.trim(),
        buildingId: resourceBuilding,
        capacity: Number(resourceCapacity),
      })
      await queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] })
      setResourceName('')
      setResourceCategory('')
      setResourceBuilding('')
      setResourceCapacity('12')
      setModalOpen(false)
      showNotice('Resource added to the campus inventory.')
    } catch (error) {
      setFormError(messageOf(error))
    }
  }

  async function inviteFaculty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    try {
      const response = await apiClient.post<{ data: { invitationToken: string } }>('/admin/faculty-invitations', {
        name: memberName.trim(),
        email: memberEmail.trim(),
        departmentIds,
        permissions: canApproveStudents ? ['students:approve'] : [],
      })
      setInvitationToken(response.data.data.invitationToken)
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
      showNotice('Faculty invitation created. Share the token securely with the invitee.')
    } catch (error) {
      setFormError(messageOf(error))
    }
  }

  async function toggleResource(resource: Resource) {
    setWorkingId(resource.id)
    setFormError('')
    try {
      await apiClient.patch(`/admin/resources/${encodeURIComponent(resource.id)}`, {
        status: resource.status === 'Available' ? 'MAINTENANCE' : 'AVAILABLE',
      })
      await queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] })
      await queryClient.invalidateQueries({ queryKey: ['resources'] })
    } catch (error) {
      setFormError(messageOf(error))
    } finally {
      setWorkingId('')
    }
  }

  async function toggleUser(user: ApiUser) {
    const suspend = user.status === 'ACTIVE'
    const reason = suspend ? window.prompt(`Why are you suspending ${user.name}?`) : undefined
    if (suspend && !reason?.trim()) return
    setWorkingId(user._id)
    setFormError('')
    try {
      await apiClient.patch(`/admin/users/${encodeURIComponent(user._id)}/status`, {
        status: suspend ? 'SUSPENDED' : 'ACTIVE',
        ...(reason ? { reason: reason.trim() } : {}),
      })
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
      showNotice(`${user.name} access was updated.`)
    } catch (error) {
      setFormError(messageOf(error))
    } finally {
      setWorkingId('')
    }
  }

  const resourceForm = (
    <form className="booking-form" onSubmit={(event) => void createResource(event)}>
      <label>Resource name<input required minLength={2} maxLength={120} value={resourceName} onChange={(event) => setResourceName(event.target.value)} placeholder="e.g. Seminar Room 2" /></label>
      <label>Category<input required minLength={2} maxLength={60} value={resourceCategory} onChange={(event) => setResourceCategory(event.target.value)} placeholder="e.g. Meeting rooms" /></label>
      <label>Building<select required value={resourceBuilding} onChange={(event) => setResourceBuilding(event.target.value)}><option value="">Choose a campus building</option>{buildingQuery.data?.map((building) => <option key={building._id} value={building._id}>{building.name} ({building.code})</option>)}</select></label>
      {!buildingQuery.isPending && !buildingQuery.data?.length && <p className="form-error">Create a campus building before adding a resource.</p>}
      <label>Capacity<input required type="number" min="1" max="2000" value={resourceCapacity} onChange={(event) => setResourceCapacity(event.target.value)} /></label>
      {formError && <p className="form-error">{formError}</p>}
      <div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setModalOpen(false)}>Cancel</button><button type="submit" className="button button-primary" disabled={buildingQuery.isPending || !buildingQuery.data?.length}>Add resource</button></div>
    </form>
  )

  const facultyForm = (
    <form className="booking-form" onSubmit={(event) => void inviteFaculty(event)}>
      {invitationToken ? <>
        <p>Share this one-time invitation token with the faculty member. It expires in 72 hours.</p>
        <textarea readOnly rows={3} value={invitationToken} aria-label="Faculty invitation token" />
        <button type="button" className="button button-secondary" onClick={() => {
          void navigator.clipboard.writeText(invitationToken)
            .then(() => showNotice('Invitation token copied.'))
            .catch(() => setFormError('Clipboard access is unavailable; copy the token manually.'))
        }}>Copy invitation token</button>
      </> : <>
        <label>Full name<input required minLength={2} value={memberName} onChange={(event) => setMemberName(event.target.value)} placeholder="e.g. Morgan Lee" /></label>
        <label>University email<input required type="email" value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} placeholder="name@university.edu" /></label>
        <fieldset><legend>Authorized departments</legend>
          {departmentQuery.data?.map((department) => <label key={department._id}><input type="checkbox" checked={departmentIds.includes(department._id)} onChange={(event) => setDepartmentIds(event.target.checked ? [...departmentIds, department._id] : departmentIds.filter((id) => id !== department._id))} /> {department.name} ({department.code})</label>)}
          {!departmentQuery.isPending && !departmentQuery.data?.length && <p className="form-error">Create a department before inviting faculty.</p>}
        </fieldset>
        <label><input type="checkbox" checked={canApproveStudents} onChange={(event) => setCanApproveStudents(event.target.checked)} /> May approve student requests in assigned departments</label>
        {formError && <p className="form-error">{formError}</p>}
        <div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setModalOpen(false)}>Cancel</button><button type="submit" className="button button-primary" disabled={!departmentIds.length || departmentQuery.isPending}>Create invitation</button></div>
      </>}
    </form>
  )

  return (
    <motion.div className="management-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <PageHeader eyebrow="CAMPUS OPERATIONS" title={isResources ? 'Resource management' : 'People & access'} description={isResources ? 'Keep campus spaces accurate, available and ready to use.' : 'Review campus members and invite faculty to authorized departments.'} actions={<button className="button button-primary" onClick={() => { setFormError(''); setInvitationToken(''); setModalOpen(true) }}><Plus size={16} />{isResources ? 'Add resource' : 'Invite faculty'}</button>} />
      {formError && !modalOpen && <p className="form-error" role="alert">{formError}</p>}
      <div className="management-stats">
        <article className="panel management-stat"><span className="management-stat-icon lavender"><Building2 size={18} /></span><span><small>{isResources ? 'Campus resources' : 'Campus members'}</small><b>{total}</b></span><i>Across campus</i></article>
        <article className="panel management-stat"><span className="management-stat-icon mint"><Check size={18} /></span><span><small>{isResources ? 'Available' : 'Active'}</small><b>{activeCount}</b></span><i>Current page</i></article>
        <article className="panel management-stat"><span className="management-stat-icon peach"><Shield size={18} /></span><span><small>{isResources ? 'Maintenance' : 'Pending students'}</small><b>{attentionCount}</b></span><i>Current page</i></article>
      </div>
      <section className="panel management-table-panel">
        <div className="management-toolbar">
          <div><h2>{isResources ? 'Campus inventory' : 'Member directory'}</h2><p>{isResources ? 'Records managed by your campus administrators.' : 'Campus-scoped accounts and their current status.'}</p></div>
          <label className="table-search"><Search size={15} /><input placeholder={isResources ? 'Search campus resources...' : 'Search members...'} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} /></label>
        </div>
        {loading ? <div className="table-empty" role="status">Loading campus records…</div>
          : loadError ? <div className="table-empty" role="alert">Records could not be loaded. <button className="text-link" onClick={() => void (isResources ? resourceQuery.refetch() : usersQuery.refetch())}>Try again</button></div>
            : isResources ? resources.length
              ? <div className="table-scroll"><table className="data-table management-table"><thead><tr><th>RESOURCE</th><th>CATEGORY</th><th>CAPACITY</th><th>AVAILABILITY</th><th>ACTIONS</th></tr></thead><tbody>
                {resources.map((resource) => <tr key={resource.id}><td><div className="table-resource">{resource.image && <img className="management-thumb" src={resource.image} alt="" />}<span><b>{resource.name}</b><small>{resource.building}</small></span></div></td><td>{resource.category}</td><td>{resource.capacity} people</td><td><StatusBadge status={resource.status} /></td><td><button className="text-button" disabled={workingId === resource.id} onClick={() => void toggleResource(resource)}>{resource.status === 'Available' ? 'Set maintenance' : 'Set available'} <ArrowRight size={13} /></button></td></tr>)}
              </tbody></table></div>
              : <div className="table-empty"><ArrowDownUp size={23} /><b>No campus resources</b><span>Add the first resource after creating a campus building.</span></div>
              : users.length
                ? <div className="table-scroll"><table className="data-table management-table"><thead><tr><th>MEMBER</th><th>DEPARTMENT</th><th>ROLE</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
                  {users.map((member) => <tr key={member._id}><td><div className="table-resource"><span className="management-avatar">{member.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><span><b>{member.name}</b><small>{member.email}</small></span></div></td><td>{member.departmentId?.name ?? '—'}</td><td><span className="role-label">{member.role.toLowerCase()}</span></td><td><StatusBadge status={member.status === 'ACTIVE' ? 'Active' : member.status === 'SUSPENDED' ? 'Suspended' : member.status === 'REJECTED' ? 'Rejected' : 'Pending'} /></td><td>{['ACTIVE', 'SUSPENDED'].includes(member.status) && <button className="text-button" disabled={workingId === member._id} onClick={() => void toggleUser(member)}>{member.status === 'ACTIVE' ? 'Suspend access' : 'Reactivate'} <ArrowRight size={13} /></button>}</td></tr>)}
                </tbody></table></div>
                : <div className="table-empty"><ArrowDownUp size={23} /><b>No members found</b><span>Campus accounts will appear here after student registration or faculty invitation.</span></div>}
        <div className="table-pagination"><span>Page <b>{page}</b> of <b>{pages}</b> · <b>{total}</b> records</span><div><button className="icon-button" disabled={page <= 1} aria-label="Previous page" onClick={() => setPage((current) => current - 1)}><ChevronLeft size={17} /></button><button className="pagination-page">{page}</button><button className="icon-button" disabled={page >= pages} aria-label="Next page" onClick={() => setPage((current) => current + 1)}><ChevronRight size={17} /></button></div></div>
      </section>
      <AnimatePresence>{notice && <motion.div className="toast-message" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{notice}</motion.div>}</AnimatePresence>
      <AnimatePresence>{modalOpen && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false) }}><motion.section className="booking-modal admin-modal" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>
        <div className="modal-heading"><div><p className="eyebrow">{isResources ? 'CAMPUS INVENTORY' : 'CAMPUS COMMUNITY'}</p><h2>{isResources ? 'Add a resource' : invitationToken ? 'Faculty invitation created' : 'Invite faculty'}</h2></div><button className="icon-button" aria-label="Close dialog" onClick={() => setModalOpen(false)}><X size={19} /></button></div>
        {isResources ? resourceForm : facultyForm}
      </motion.section></motion.div>}</AnimatePresence>
    </motion.div>
  )
}
