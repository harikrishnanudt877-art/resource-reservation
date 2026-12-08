import { ArrowRight, Building2, Check, Clipboard, LogOut, Search, ShieldCheck, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { platformApiClient } from '../lib/platform-api-client'
import { getApiErrorMessage } from '../lib/get-api-error-message'

interface PlatformUser {
  id: string
  name: string
  email: string
}

interface OnboardingRequest {
  id: string
  collegeName: string
  slug: string
  allowedEmailDomains: string[]
  contactName: string
  contactEmail: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  createdAt: string
  rejectionReason?: string
  firstAdminCreated: boolean
}

interface RequestResponse {
  data: OnboardingRequest[]
  pagination: { page: number; pageSize: number; total: number; pages: number }
}

interface AdminInvitationResponse {
  data: { token: string; expiresAt: string }
}

interface PlatformLoginErrorResponse {
  error?: { code?: string }
}

export function PlatformPortalPage() {
  const queryClient = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('PENDING')
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [workingId, setWorkingId] = useState('')
  const [rejectId, setRejectId] = useState('')
  const [rejectionReason, setRejectionReason] = useState('')
  const [invitation, setInvitation] = useState<{ collegeName: string; token: string; expiresAt: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const platformUserQuery = useQuery({
    queryKey: ['platform', 'me'],
    queryFn: async () => {
      try {
        return (await platformApiClient.get<{ data: { user: PlatformUser } }>('/platform/auth/me')).data.data.user
      } catch (requestError) {
        if (axios.isAxiosError(requestError) && requestError.response?.status === 401) return null
        throw requestError
      }
    },
    retry: false,
  })
  const platformUser = platformUserQuery.data ?? null
  const requestsQuery = useQuery({
    queryKey: ['platform', 'onboarding', status, search, page],
    enabled: Boolean(platformUser),
    queryFn: async () => (await platformApiClient.get<RequestResponse>('/platform/onboarding', {
      params: {
        page,
        pageSize: 20,
        status: status === 'ALL' ? undefined : status,
        search: search.trim() || undefined,
      },
    })).data,
  })

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setWorkingId('login')
    try {
      const response = await platformApiClient.post<{ data: { user: PlatformUser } }>('/platform/auth/login', {
        email: email.trim(),
        password,
      })
      queryClient.setQueryData(['platform', 'me'], response.data.data.user)
      setPassword('')
      await queryClient.invalidateQueries({ queryKey: ['platform', 'onboarding'] })
    } catch (requestError) {
      if (
        axios.isAxiosError<PlatformLoginErrorResponse>(requestError)
        && requestError.response?.status === 429
        && requestError.response.data.error?.code === 'PLATFORM_LOGIN_RATE_LIMITED'
      ) {
        const retryAfter = Number(requestError.response.headers['retry-after'])
        const cooldown = Number.isFinite(retryAfter) && retryAfter > 0
          ? ` Try again in about ${Math.ceil(retryAfter / 60)} minute(s).`
          : ' Wait about 15 minutes before trying again.'
        setError(`Platform sign-in is temporarily rate-limited.${cooldown} For local development only, restart the backend to clear its in-memory limiter; production limits are unchanged.`)
      } else {
        setError(getApiErrorMessage(requestError))
      }
    } finally {
      setWorkingId('')
    }
  }

  async function signOut() {
    setError('')
    try {
      await platformApiClient.post('/platform/auth/logout')
      queryClient.removeQueries({ queryKey: ['platform'] })
      queryClient.setQueryData(['platform', 'me'], null)
      setInvitation(null)
    } catch {
      setError('Platform sign out failed. Please try again; your session is still active.')
    }
  }

  async function approve(request: OnboardingRequest) {
    setError('')
    setWorkingId(request.id)
    try {
      const response = await platformApiClient.post<{
        data: { invitation: { token: string; expiresAt: string } }
      }>(`/platform/onboarding/${encodeURIComponent(request.id)}/approve`)
      setInvitation({ collegeName: request.collegeName, ...response.data.data.invitation })
      setCopied(false)
      await queryClient.invalidateQueries({ queryKey: ['platform', 'onboarding'] })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setWorkingId('')
    }
  }

  async function reject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!rejectId) return
    setError('')
    setWorkingId(rejectId)
    try {
      await platformApiClient.post(`/platform/onboarding/${encodeURIComponent(rejectId)}/reject`, {
        reason: rejectionReason.trim(),
      })
      setRejectId('')
      setRejectionReason('')
      await queryClient.invalidateQueries({ queryKey: ['platform', 'onboarding'] })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setWorkingId('')
    }
  }

  async function renewInvitation(request: OnboardingRequest) {
    setError('')
    setWorkingId(request.id)
    try {
      const response = await platformApiClient.post<AdminInvitationResponse>(
        `/platform/onboarding/${encodeURIComponent(request.id)}/admin-invitation`,
      )
      setInvitation({ collegeName: request.collegeName, ...response.data.data })
      setCopied(false)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setWorkingId('')
    }
  }

  const invitationUrl = invitation
    ? `${window.location.origin}/accept-campus-admin-invitation#token=${encodeURIComponent(invitation.token)}`
    : ''

  async function copyInvitation() {
    if (!invitationUrl) return
    try {
      await navigator.clipboard.writeText(invitationUrl)
      setCopied(true)
    } catch {
      setError('Clipboard access is unavailable. Select and copy the invitation link below.')
    }
  }

  if (platformUserQuery.isPending) {
    return <main className="platform-page"><div className="platform-loading" role="status">Checking platform access…</div></main>
  }

  if (!platformUser) {
    return (
      <main className="platform-page platform-login-page">
        <section className="platform-login-card panel">
          <div className="platform-brand"><span className="brand-mark"><ShieldCheck size={17} /></span><span>CampusSphere <small>PLATFORM</small></span></div>
          <p className="eyebrow">SECURE OPERATOR ACCESS</p>
          <h1>Platform sign in</h1>
          <p className="platform-intro">Review institution requests and provision college workspaces.</p>
          {platformUserQuery.isError && <p className="form-error" role="alert">Platform access could not be checked. Refresh the page to retry.</p>}
          <form className="institution-form" onSubmit={(event) => void signIn(event)}>
            <label>Platform email<input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label>Password<input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="button button-primary institution-submit" disabled={workingId === 'login'}>{workingId === 'login' ? 'Signing in…' : 'Sign in'} <ArrowRight size={16} /></button>
          </form>
          <p className="platform-login-note">Use the separate Platform Admin credentials, not a college Admin account. After repeated failed attempts, wait for the cooldown; in local development only, restart the backend to clear its in-memory limiter.</p>
        </section>
      </main>
    )
  }

  return (
    <main className="platform-page">
      <header className="platform-header">
        <div className="platform-brand"><span className="brand-mark"><ShieldCheck size={17} /></span><span>CampusSphere <small>PLATFORM</small></span></div>
        <div className="platform-operator"><span>{platformUser.name}<small>{platformUser.email}</small></span><button className="button button-secondary button-small" onClick={() => void signOut()}><LogOut size={14} /> Sign out</button></div>
      </header>
      <section className="platform-content">
        <div className="platform-page-heading">
          <div><p className="eyebrow">INSTITUTION NETWORK</p><h1>College onboarding</h1><p>Review requests before a college is added to the CampusSphere directory.</p></div>
          <span className="platform-secure-label"><ShieldCheck size={15} /> Platform-authorized</span>
        </div>
        {error && <p className="form-error platform-error" role="alert">{error}</p>}
        {invitation && <section className="platform-invitation panel" aria-live="polite">
          <div><p className="eyebrow">ONE-TIME ADMIN INVITATION</p><h2>{invitation.collegeName} is provisioned</h2><p>Share this link with the institution contact. It expires {new Date(invitation.expiresAt).toLocaleString()} and is not emailed automatically.</p></div>
          <div className="platform-invitation-link"><input aria-label="First Admin invitation link" readOnly value={invitationUrl} /><button className="button button-primary button-small" onClick={() => void copyInvitation()}><Clipboard size={14} />{copied ? 'Copied' : 'Copy link'}</button></div>
          <button className="icon-button platform-invitation-close" aria-label="Close invitation" onClick={() => setInvitation(null)}><X size={17} /></button>
        </section>}
        <section className="platform-requests panel">
          <div className="platform-requests-toolbar">
            <div><h2>Institution requests <span className="count-badge">{requestsQuery.data?.pagination.total ?? 0}</span></h2><p>Only this separate platform account can approve or provision colleges.</p></div>
            <div className="platform-request-filters">
              <label className="table-search"><Search size={15} /><input placeholder="Search colleges or contacts..." value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} /></label>
              <select aria-label="Filter onboarding request status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="ALL">All requests</option></select>
            </div>
          </div>
          {requestsQuery.isPending ? <div className="table-empty" role="status">Loading institution requests…</div>
            : requestsQuery.isError ? <div className="table-empty" role="alert">Requests could not be loaded. <button className="text-link" onClick={() => void requestsQuery.refetch()}>Try again</button></div>
              : requestsQuery.data.data.length ? <div className="platform-request-list">{requestsQuery.data.data.map((request) => <article className="platform-request" key={request.id}>
                <div className="platform-request-main">
                  <div className="platform-request-title"><span className="platform-request-icon"><Building2 size={17} /></span><div><h3>{request.collegeName}</h3><span>{request.slug}</span></div><span className={`platform-status platform-status-${request.status.toLowerCase()}`}>{request.status}</span></div>
                  <div className="platform-request-details"><span><small>CONTACT</small>{request.contactName}<b>{request.contactEmail}</b></span><span><small>EMAIL DOMAINS</small>{request.allowedEmailDomains.join(', ')}</span><span><small>SUBMITTED</small>{new Date(request.createdAt).toLocaleDateString()}</span></div>
                  {request.rejectionReason && <p className="platform-rejection-reason">Reason: {request.rejectionReason}</p>}
                </div>
                <div className="platform-request-actions">
                  {request.status === 'PENDING' && <>
                    <button className="button button-secondary button-small" disabled={Boolean(workingId)} onClick={() => setRejectId(request.id)}><X size={14} /> Reject</button>
                    <button className="button button-primary button-small" disabled={Boolean(workingId)} onClick={() => void approve(request)}><Check size={14} /> Approve & provision</button>
                  </>}
                  {request.status === 'APPROVED' && (request.firstAdminCreated
                    ? <span className="platform-first-admin"><Check size={14} /> First Admin provisioned</span>
                    : <button className="button button-secondary button-small" disabled={Boolean(workingId)} onClick={() => void renewInvitation(request)}><Clipboard size={14} /> Create new Admin link</button>)}
                </div>
              </article>)}</div>
                : <div className="table-empty"><b>No matching requests</b><span>New college requests will appear here after submission.</span></div>}
          {requestsQuery.data && requestsQuery.data.pagination.pages > 1 && <div className="table-pagination"><span>Page {page} of {requestsQuery.data.pagination.pages}</span><div><button className="button button-secondary button-small" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button className="button button-secondary button-small" disabled={page >= requestsQuery.data.pagination.pages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>}
        </section>
      </section>
      {rejectId && <div className="modal-backdrop"><section className="booking-modal admin-modal" role="dialog" aria-modal="true" aria-labelledby="platform-reject-title">
        <div className="modal-heading"><div><p className="eyebrow">ONBOARDING DECISION</p><h2 id="platform-reject-title">Reject request</h2></div><button className="icon-button" aria-label="Close dialog" onClick={() => { setRejectId(''); setRejectionReason('') }}><X size={19} /></button></div>
        <form className="booking-form" onSubmit={(event) => void reject(event)}><label>Reason<textarea required minLength={5} maxLength={1000} rows={4} value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} /></label><div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => { setRejectId(''); setRejectionReason('') }}>Cancel</button><button type="submit" className="button button-danger" disabled={Boolean(workingId)}>Reject request</button></div></form>
      </section></div>}
    </main>
  )
}
