import { ArrowLeft, ArrowRight, Command, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { apiClient } from '../lib/api-client'
import { campusDirectoryErrorMessage } from '../lib/campus-directory-error'
import { getApiErrorMessage } from '../lib/get-api-error-message'
import { useAuth } from '../contexts/useAuth'
import { SearchableSelect } from '../components/ui/SearchableSelect'

interface CampusOption {
  id: string
  name: string
  slug: string
  registrationOpen: boolean
}

interface DepartmentOption {
  _id: string
  name: string
  code: string
}

const academicYears = Array.from({ length: 10 }, (_, index) => index + 1)

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register'
  const { signIn } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const loginMessage = !isRegister && typeof location.state?.message === 'string' ? location.state.message : ''
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [campusSelection, setCampusSelection] = useState<string | null>(null)
  const [registerNumber, setRegisterNumber] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [academicYear, setAcademicYear] = useState('1')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const campusesQuery = useQuery({
    queryKey: ['campuses'],
    queryFn: async () => (await apiClient.get<{ data: CampusOption[] }>('/campuses')).data.data,
  })
  const availableCampuses = campusesQuery.data?.filter((campus) => !isRegister || campus.registrationOpen) ?? []
  const selectedCampusId = campusSelection ?? availableCampuses[0]?.id ?? ''
  const selectedCampus = availableCampuses.find((campus) => campus.id === selectedCampusId)
  const selectedCampusSlug = selectedCampus?.slug ?? ''
  const departmentsQuery = useQuery({
    queryKey: ['campuses', selectedCampusId, 'departments'],
    queryFn: async () => (await apiClient.get<{ data: DepartmentOption[] }>(`/campuses/${encodeURIComponent(selectedCampusId)}/departments`)).data.data,
    enabled: isRegister && Boolean(selectedCampusId),
  })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!selectedCampusSlug) {
      setError('Select an available college before continuing.')
      return
    }
    if (isSubmitting) return
    setIsSubmitting(true)
    try {
      if (isRegister) {
        await apiClient.post('/auth/register', {
          campusId: selectedCampusId,
          name: name.trim(),
          email: email.trim(),
          registerNumber: registerNumber.trim(),
          departmentId,
          academicYear: Number(academicYear),
          password,
        })
        setSubmitted(true)
        return
      }
      await signIn({ campusSlug: selectedCampusSlug, email: email.trim(), password })
      navigate('/app', { replace: true })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-aside">
        <Link to="/" className="brand auth-brand"><span className="brand-mark"><Command size={17} /></span><span>campus<span className="brand-light">sphere</span></span></Link>
        <div className="auth-aside-content"><p className="eyebrow">YOUR CAMPUS, IN SYNC</p><h1>A little more room for <span>great things.</span></h1><p>Find your place to learn, create and bring people together.</p><div className="auth-quote"><span><ShieldCheck size={19} /></span><p>Find campus spaces that support learning, research and collaboration.</p></div></div>
        <div className="auth-aside-foot"><ShieldCheck size={15} /> A thoughtful home for your campus life</div>
      </section>
      <section className="auth-main">
        <Link to="/" className="auth-back"><ArrowLeft size={15} /> Back to home</Link>
        <div className="auth-form-wrap">
          <div className="auth-heading"><span className="auth-mobile-mark"><Command size={18} /></span><p className="eyebrow">{isRegister ? 'JOIN YOUR CAMPUS' : 'WELCOME BACK'}</p><h2>{isRegister ? 'Create your account' : 'Good to see you again.'}</h2><p>{isRegister ? 'Submit your student registration for campus approval.' : 'Sign in to pick up where you left off.'}</p></div>
          {submitted ? (
            <div className="auth-form" role="status">
              <p>Your registration request was submitted. You can sign in after your campus approves your application.</p>
              <Link className="button button-primary auth-submit" to="/login">Continue to sign in <ArrowRight size={16} /></Link>
            </div>
          ) : (
            <form onSubmit={submit} className="auth-form">
              {loginMessage && <p className="auth-feedback" role="status">{loginMessage}</p>}
              {isRegister && <label>Full name<input required autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Alex Morgan" /></label>}
              <label htmlFor="college-selector">College<SearchableSelect
                id="college-selector"
                label="Search and select a college"
                value={selectedCampusId}
                options={availableCampuses.map((campus) => ({ value: campus.id, label: campus.name, secondary: campus.slug }))}
                onChange={(value) => { setCampusSelection(value); setDepartmentId('') }}
                placeholder="Search colleges..."
                emptyMessage="No colleges match your search."
                disabled={campusesQuery.isPending || !availableCampuses.length}
                required
                describedBy="campus-feedback"
              /></label>
              <div id="campus-feedback" aria-live="polite">
                {campusesQuery.isPending && <p className="auth-feedback" role="status">Loading campuses…</p>}
                {campusesQuery.isError && <p className="form-error" role="alert">{campusDirectoryErrorMessage(campusesQuery.error, import.meta.env.DEV)} <button type="button" className="text-link" onClick={() => void campusesQuery.refetch()}>Try again</button></p>}
                {!campusesQuery.isPending && !campusesQuery.isError && !availableCampuses.length && <p className="auth-feedback" role="status">{isRegister ? 'No colleges are currently accepting student registration.' : 'No active colleges are available.'} Please contact CampusSphere support.</p>}
              </div>
              {isRegister && <>
                <label>Register number<input required autoComplete="off" value={registerNumber} onChange={(event) => setRegisterNumber(event.target.value)} placeholder="Your institutional registration number" /></label>
                <label>Department<select required value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} disabled={!selectedCampusId || departmentsQuery.isPending || departmentsQuery.isError || !departmentsQuery.data?.length} aria-describedby="department-feedback"><option value="">{!selectedCampusId ? 'Select a campus first' : departmentsQuery.isPending ? 'Loading departments…' : departmentsQuery.data?.length ? 'Choose your department' : 'No departments available'}</option>{departmentsQuery.data?.map((department) => <option key={department._id} value={department._id}>{department.code} — {department.name}</option>)}</select></label>
                <div id="department-feedback" aria-live="polite">
                  {!selectedCampusId && <p className="auth-feedback" role="status">Select a campus to load its departments.</p>}
                  {selectedCampusId && departmentsQuery.isPending && <p className="auth-feedback" role="status">Loading departments…</p>}
                  {departmentsQuery.isError && <p className="form-error" role="alert">Departments could not be loaded. <button type="button" className="text-link" onClick={() => void departmentsQuery.refetch()}>Try again</button></p>}
                  {selectedCampusId && !departmentsQuery.isPending && !departmentsQuery.isError && !departmentsQuery.data?.length && <p className="auth-feedback" role="status">No active departments are configured for this campus. Please contact a campus administrator.</p>}
                </div>
                <label>Academic year<select required value={academicYear} onChange={(event) => setAcademicYear(event.target.value)}>{academicYears.map((year) => <option key={year} value={year}>Year {year}</option>)}</select></label>
              </>}
              <label>Institutional email<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@university.edu" /></label>
              <label>Password<div className="password-field"><input required minLength={isRegister ? 12 : undefined} type={visible ? 'text' : 'password'} autoComplete={isRegister ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={isRegister ? 'At least 12 characters' : 'Your password'} /><button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <button type="submit" className="button button-primary auth-submit" disabled={isSubmitting || !selectedCampusSlug || campusesQuery.isError || (isRegister && (!departmentId || departmentsQuery.isPending || departmentsQuery.isError))}>{isSubmitting ? (isRegister ? 'Submitting…' : 'Signing in…') : (isRegister ? 'Submit registration' : 'Sign in')} <ArrowRight size={16} /></button>
            </form>
          )}
          <p className="auth-switch">{isRegister ? 'Already have an account?' : 'New to CampusSphere?'} <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create an account'}</Link></p>
          <Link className="auth-institution-link" to="/college-onboarding">Represent a college? Request onboarding</Link>
          {!isRegister && <Link className="auth-institution-link" to="/platform">Platform operator? Sign in to the platform console</Link>}
          <p className="auth-legal">By continuing, you agree to our Terms and Privacy Policy.</p>
        </div>
        <span className="auth-copyright">© {new Date().getFullYear()} CampusSphere · Made for campus life</span>
      </section>
    </main>
  )
}
