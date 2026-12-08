import { ArrowLeft, ArrowRight, Command } from 'lucide-react'
import axios from 'axios'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiClient } from '../lib/api-client'

export function AcceptInvitationPage() {
  const navigate = useNavigate()
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setWorking(true)
    try {
      await apiClient.post('/auth/accept-invitation', { token: token.trim(), password })
      navigate('/login', { replace: true })
    } catch (requestError) {
      const message = axios.isAxiosError<{ error?: { message?: string } }>(requestError)
        ? requestError.response?.data.error?.message
        : undefined
      setError(message || 'The invitation could not be accepted.')
    } finally {
      setWorking(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-aside"><Link to="/" className="brand auth-brand"><span className="brand-mark"><Command size={17} /></span><span>campus<span className="brand-light">sphere</span></span></Link><div className="auth-aside-content"><p className="eyebrow">FACULTY ACCESS</p><h1>Your campus, <span>in sync.</span></h1><p>Accept your invitation to activate your faculty account.</p></div><div className="auth-aside-foot">Your access is assigned by your campus administrator.</div></section>
      <section className="auth-main"><Link to="/" className="auth-back"><ArrowLeft size={15} /> Back to home</Link><div className="auth-form-wrap"><div className="auth-heading"><p className="eyebrow">INVITATION</p><h2>Activate your account</h2><p>Enter the one-time token provided by your campus administrator.</p></div><form onSubmit={(event) => void submit(event)} className="auth-form"><label>Invitation token<textarea required minLength={32} maxLength={256} rows={4} value={token} onChange={(event) => setToken(event.target.value)} /></label><label>Create password<input required type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} /></label>{error && <p className="form-error" role="alert">{error}</p>}<button type="submit" className="button button-primary auth-submit" disabled={working}>Activate faculty account <ArrowRight size={16} /></button></form><p className="auth-switch">Have an account? <Link to="/login">Sign in</Link></p></div></section>
    </main>
  )
}
