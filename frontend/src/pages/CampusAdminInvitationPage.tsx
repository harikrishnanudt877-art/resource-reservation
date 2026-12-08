import { ArrowLeft, ArrowRight, Command } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiClient } from '../lib/api-client'
import { getApiErrorMessage } from '../lib/get-api-error-message'

export function CampusAdminInvitationPage() {
  const navigate = useNavigate()
  const [token, setToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)

  useEffect(() => {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (password !== confirmPassword) {
      setError('The passwords do not match.')
      return
    }
    setWorking(true)
    try {
      await apiClient.post('/auth/accept-campus-admin-invitation', { token, password })
      setToken('')
      navigate('/login', { replace: true, state: { message: 'Your college Admin account is ready. Sign in with your college and email.' } })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setWorking(false)
    }
  }

  return (
    <main className="institution-page institution-invite-page">
      <header className="institution-nav">
        <Link to="/" className="brand"><span className="brand-mark"><Command size={17} /></span><span>campus<span className="brand-light">sphere</span></span></Link>
      </header>
      <section className="institution-card panel">
        <Link to="/" className="institution-back"><ArrowLeft size={15} /> Back to CampusSphere</Link>
        <div className="institution-heading">
          <p className="eyebrow">COLLEGE ADMIN INVITATION</p>
          <h1>Set up your Admin account.</h1>
          <p>Choose a password to activate the first administrator account for your college.</p>
        </div>
        {!token
          ? <div className="form-error" role="alert">This invitation link is missing or invalid. Ask the platform operator for a new link.</div>
          : <form className="institution-form" onSubmit={(event) => void submit(event)}>
              <label>Password<input required type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 12 characters" /></label>
              <label>Confirm password<input required type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Enter your password again" /></label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="button button-primary institution-submit" type="submit" disabled={working}>{working ? 'Activating account…' : 'Activate Admin account'} <ArrowRight size={16} /></button>
            </form>}
      </section>
      <p className="institution-legal">The invitation is one-time use and expires after seven days.</p>
    </main>
  )
}
