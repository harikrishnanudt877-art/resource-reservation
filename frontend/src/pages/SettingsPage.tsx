import { motion } from 'framer-motion'
import { Bell, Check, ChevronRight, Globe2, LockKeyhole, Save, UserRound } from 'lucide-react'
import axios from 'axios'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/useAuth'
import { usePreferences } from '../contexts/usePreferences'
import { roleNames } from '../data/campusData'
import { PageHeader } from '../components/ui/PageHeader'
import { apiClient } from '../lib/api-client'

function requestMessage(error: unknown): string {
  if (axios.isAxiosError<{ error?: { message?: string } }>(error)) {
    return error.response?.data.error?.message ?? 'The request could not be completed.'
  }
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

export function SettingsPage() {
  const { user, updateProfile } = useAuth()
  const { preferences, savePreferences } = usePreferences()
  const [name, setName] = useState(user?.name ?? '')
  const [saved, setSaved] = useState('')
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTab = searchParams.get('tab')
  const [tab, setTab] = useState(initialTab === 'preferences' || initialTab === 'security' ? initialTab[0]!.toUpperCase() + initialTab.slice(1) : 'Profile')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSaved('')
    setWorking(true)
    try {
      await updateProfile(name.trim())
      setSaved('Your profile was saved.')
    } catch (requestError) {
      setError(requestMessage(requestError))
    } finally {
      setWorking(false)
    }
  }

  async function updateReservationPreferences(bookingUpdates: boolean) {
    setError('')
    setSaved('')
    setWorking(true)
    try {
      await savePreferences({ ...preferences, bookingUpdates })
      setSaved('Your notification preference was saved.')
    } catch (requestError) {
      setError(requestMessage(requestError))
    } finally {
      setWorking(false)
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSaved('')
    setWorking(true)
    try {
      await apiClient.post('/auth/change-password', { currentPassword, newPassword })
      setCurrentPassword('')
      setNewPassword('')
      setSaved('Password updated. Other active sessions have been signed out.')
    } catch (requestError) {
      setError(requestMessage(requestError))
    } finally {
      setWorking(false)
    }
  }

  return (
    <motion.div className="settings-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <PageHeader eyebrow="MAKE IT YOURS" title="Settings" description="Your account, preferences and campus profile." />
      <div className="settings-tabs">{['Profile', 'Preferences', 'Security'].map((item) => <button key={item} className={tab === item ? 'settings-tab active-settings-tab' : 'settings-tab'} onClick={() => { setTab(item); setSearchParams(item === 'Profile' ? {} : { tab: item.toLowerCase() }); setSaved(''); setError('') }}>{item}</button>)}</div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {tab === 'Profile' && <div className="settings-grid"><section className="panel profile-settings-panel"><div className="panel-heading"><div><h2>Personal information</h2><p>Update your campus account details.</p></div></div><form onSubmit={(event) => void saveProfile(event)}><div className="settings-form-grid"><label>Full name<input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label><label>Institutional email<input value={user?.email ?? ''} disabled /></label><label>Campus role<input value={user ? roleNames[user.role] : ''} disabled /></label><label>Department<input value={user?.department?.name ?? 'Not assigned'} disabled /></label></div><div className="settings-save-row"><span>{saved && <><Check size={15} /> {saved}</>}</span><button className="button button-primary" type="submit" disabled={working}><Save size={15} /> Save changes</button></div></form></section><aside className="panel profile-summary"><span className="profile-summary-icon"><UserRound size={20} /></span><h2>Your campus profile</h2><p>Your account is scoped to the institution and department assigned by campus administrators.</p><div className="summary-row"><Globe2 size={16} /><span><b>{user?.campus.name}</b><small>Campus workspace</small></span><ChevronRight size={15} /></div><div className="summary-row"><Bell size={16} /><span><b>Notifications</b><small>Manage in-app reservation updates</small></span><ChevronRight size={15} /></div><div className="summary-row"><LockKeyhole size={16} /><span><b>Account security</b><small>Change your password</small></span><ChevronRight size={15} /></div></aside></div>}
      {tab === 'Preferences' && <section className="panel preference-panel"><div className="panel-heading"><div><h2>Your preferences</h2><p>Choose whether to receive in-app reservation updates.</p></div></div><label className="preference-row"><span><b>Reservation updates</b><small>Confirmations and changes to your bookings</small></span><input type="checkbox" disabled={working} checked={preferences.bookingUpdates} onChange={(event) => void updateReservationPreferences(event.target.checked)} /></label><div className="settings-save-row"><span>{saved}</span></div></section>}
      {tab === 'Security' && <section className="panel preference-panel"><div className="panel-heading"><div><h2>Change password</h2><p>Use at least 12 characters. Other active sessions will be revoked.</p></div></div><form className="booking-form" onSubmit={(event) => void changePassword(event)}><label>Current password<input type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label><label>New password<input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></label><div className="settings-save-row"><span>{saved}</span><button className="button button-primary" type="submit" disabled={working}><LockKeyhole size={15} /> Update password</button></div></form></section>}
    </motion.div>
  )
}
