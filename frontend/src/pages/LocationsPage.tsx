import { motion } from 'framer-motion'
import { Building2, Plus, School } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { PageHeader } from '../components/ui/PageHeader'
import { StatusBadge } from '../components/ui/StatusBadge'
import { apiClient } from '../lib/api-client'

interface LocationRecord {
  _id: string
  name: string
  code: string
  address?: string
  isActive: boolean
}

function messageOf(error: unknown) {
  return axios.isAxiosError<{ error?: { message?: string } }>(error)
    ? error.response?.data.error?.message ?? 'The request could not be completed.'
    : error instanceof Error ? error.message : 'The request could not be completed.'
}

export function LocationsPage() {
  const queryClient = useQueryClient()
  const [departmentName, setDepartmentName] = useState('')
  const [departmentCode, setDepartmentCode] = useState('')
  const [editingDepartmentId, setEditingDepartmentId] = useState('')
  const [editingDepartmentName, setEditingDepartmentName] = useState('')
  const [editingDepartmentCode, setEditingDepartmentCode] = useState('')
  const [buildingName, setBuildingName] = useState('')
  const [buildingCode, setBuildingCode] = useState('')
  const [buildingAddress, setBuildingAddress] = useState('')
  const [error, setError] = useState('')
  const [working, setWorking] = useState('')
  const departmentsQuery = useQuery({
    queryKey: ['admin', 'departments'],
    queryFn: async () => (await apiClient.get<{ data: LocationRecord[] }>('/admin/departments')).data.data,
  })
  const buildingsQuery = useQuery({
    queryKey: ['admin', 'buildings'],
    queryFn: async () => (await apiClient.get<{ data: LocationRecord[] }>('/admin/buildings')).data.data,
  })

  async function addDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      await apiClient.post('/admin/departments', { name: departmentName.trim(), code: departmentCode.trim() })
      setDepartmentName('')
      setDepartmentCode('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'departments'] }),
        queryClient.invalidateQueries({ queryKey: ['campuses'] }),
      ])
    } catch (requestError) {
      setError(messageOf(requestError))
    }
  }

  function startDepartmentEdit(item: LocationRecord) {
    setError('')
    setEditingDepartmentId(item._id)
    setEditingDepartmentName(item.name)
    setEditingDepartmentCode(item.code)
  }

  function cancelDepartmentEdit() {
    setEditingDepartmentId('')
    setEditingDepartmentName('')
    setEditingDepartmentCode('')
  }

  async function saveDepartmentEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setWorking(editingDepartmentId)
    setError('')
    try {
      await apiClient.patch(`/admin/departments/${encodeURIComponent(editingDepartmentId)}`, {
        name: editingDepartmentName.trim(),
        code: editingDepartmentCode.trim(),
      })
      cancelDepartmentEdit()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'departments'] }),
        queryClient.invalidateQueries({ queryKey: ['campuses'] }),
      ])
    } catch (requestError) {
      setError(messageOf(requestError))
    } finally {
      setWorking('')
    }
  }

  async function addBuilding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      await apiClient.post('/admin/buildings', {
        name: buildingName.trim(),
        code: buildingCode.trim(),
        ...(buildingAddress.trim() ? { address: buildingAddress.trim() } : {}),
      })
      setBuildingName('')
      setBuildingCode('')
      setBuildingAddress('')
      await queryClient.invalidateQueries({ queryKey: ['admin', 'buildings'] })
    } catch (requestError) {
      setError(messageOf(requestError))
    }
  }

  async function setActive(kind: 'departments' | 'buildings', item: LocationRecord) {
    setWorking(item._id)
    setError('')
    try {
      await apiClient.patch(`/admin/${kind}/${encodeURIComponent(item._id)}`, { isActive: !item.isActive })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', kind] }),
        ...(kind === 'departments' ? [queryClient.invalidateQueries({ queryKey: ['campuses'] })] : []),
      ])
    } catch (requestError) {
      setError(messageOf(requestError))
    } finally {
      setWorking('')
    }
  }

  return (
    <motion.div className="management-page locations-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <PageHeader eyebrow="CAMPUS OPERATIONS" title="Departments & buildings" description="Manage the campus structure used for student approvals and resource locations." />
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="settings-grid locations-grid">
        <section className="panel management-table-panel locations-panel">
          <div className="panel-heading"><div><h2><School size={18} /> Departments</h2><p>Faculty approval permissions are assigned by department.</p></div></div>
          <form className="booking-form locations-form" onSubmit={(event) => void addDepartment(event)}>
            <label>Department name<input required minLength={2} maxLength={120} value={departmentName} onChange={(event) => setDepartmentName(event.target.value)} placeholder="e.g. Engineering" /></label>
            <label>Department code<input required minLength={2} maxLength={20} value={departmentCode} onChange={(event) => setDepartmentCode(event.target.value)} placeholder="e.g. ENG" /></label>
            <button className="button button-primary" type="submit"><Plus size={15} /> Add department</button>
          </form>
          {editingDepartmentId && <form className="booking-form locations-form locations-edit-form" onSubmit={(event) => void saveDepartmentEdit(event)}>
            <label>Edit department name<input required minLength={2} maxLength={120} value={editingDepartmentName} onChange={(event) => setEditingDepartmentName(event.target.value)} /></label>
            <label>Edit department code<input required minLength={2} maxLength={20} value={editingDepartmentCode} onChange={(event) => setEditingDepartmentCode(event.target.value)} /></label>
            <div className="modal-actions">
              <button type="button" className="button button-secondary" onClick={cancelDepartmentEdit}>Cancel</button>
              <button type="submit" className="button button-primary" disabled={working === editingDepartmentId}>Save changes</button>
            </div>
          </form>}
          {departmentsQuery.isPending
            ? <div className="table-empty" role="status">Loading departments…</div>
            : departmentsQuery.isError
              ? <div className="table-empty" role="alert">Departments could not be loaded. <button type="button" className="text-link" onClick={() => void departmentsQuery.refetch()}>Try again</button></div>
              : departmentsQuery.data?.length
                ? <div className="table-scroll locations-table-wrap"><table className="data-table locations-table locations-departments-table"><thead><tr><th>DEPARTMENT</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{departmentsQuery.data.map((item) => <tr key={item._id}><td><b>{item.name}</b><small>{item.code}</small></td><td><StatusBadge status={item.isActive ? 'Active' : 'Inactive'} /></td><td><div className="table-actions"><button className="text-button" disabled={Boolean(working)} onClick={() => startDepartmentEdit(item)}>Edit</button><button className="text-button" disabled={working === item._id} onClick={() => void setActive('departments', item)}>{item.isActive ? 'Deactivate' : 'Activate'}</button></div></td></tr>)}</tbody></table></div>
                : <div className="table-empty">No departments yet.</div>}
        </section>
        <section className="panel management-table-panel locations-panel">
          <div className="panel-heading"><div><h2><Building2 size={18} /> Buildings</h2><p>Resources must be assigned to an active building.</p></div></div>
          <form className="booking-form locations-form locations-building-form" onSubmit={(event) => void addBuilding(event)}>
            <label>Building name<input required minLength={2} maxLength={120} value={buildingName} onChange={(event) => setBuildingName(event.target.value)} placeholder="e.g. Science Building" /></label>
            <label>Building code<input required minLength={2} maxLength={20} value={buildingCode} onChange={(event) => setBuildingCode(event.target.value)} placeholder="e.g. SCI" /></label>
            <label className="locations-form-full">Address (optional)<input maxLength={250} value={buildingAddress} onChange={(event) => setBuildingAddress(event.target.value)} /></label>
            <button className="button button-primary" type="submit"><Plus size={15} /> Add building</button>
          </form>
          {buildingsQuery.isPending
            ? <div className="table-empty" role="status">Loading buildings…</div>
            : buildingsQuery.isError
              ? <div className="table-empty" role="alert">Buildings could not be loaded.</div>
              : buildingsQuery.data?.length
                ? <div className="table-scroll locations-table-wrap"><table className="data-table locations-table locations-buildings-table"><thead><tr><th>BUILDING</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{buildingsQuery.data.map((item) => <tr key={item._id}><td><b>{item.name}</b><small>{item.code}{item.address ? ` · ${item.address}` : ''}</small></td><td><StatusBadge status={item.isActive ? 'Active' : 'Inactive'} /></td><td><div className="table-actions"><button className="text-button" disabled={working === item._id} onClick={() => void setActive('buildings', item)}>{item.isActive ? 'Deactivate' : 'Reactivate'}</button></div></td></tr>)}</tbody></table></div>
                : <div className="table-empty">No buildings yet.</div>}
        </section>
      </div>
    </motion.div>
  )
}
