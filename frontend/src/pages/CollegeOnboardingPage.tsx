import { ArrowLeft, ArrowRight, Command } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { getApiErrorMessage } from '../lib/get-api-error-message'
import { apiClient } from '../lib/api-client'

export function CollegeOnboardingPage() {
  const [collegeName, setCollegeName] = useState('')
  const [slug, setSlug] = useState('')
  const [emailDomains, setEmailDomains] = useState('')
  const [contactName, setContactName] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [working, setWorking] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setWorking(true)
    try {
      await apiClient.post('/campus-onboarding', {
        collegeName: collegeName.trim(),
        slug: slug.trim().toLowerCase(),
        allowedEmailDomains: emailDomains.split(',').map((domain) => domain.trim().toLowerCase()).filter(Boolean),
        contactName: contactName.trim(),
        contactEmail: contactEmail.trim(),
      })
      setSubmitted(true)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setWorking(false)
    }
  }

  return (
    <main className="institution-page">
      <header className="institution-nav">
        <Link to="/" className="brand"><span className="brand-mark"><Command size={17} /></span><span>campus<span className="brand-light">sphere</span></span></Link>
        <Link to="/login" className="button button-secondary button-small">College sign in</Link>
      </header>
      <section className="institution-card panel">
        <Link to="/" className="institution-back"><ArrowLeft size={15} /> Back to CampusSphere</Link>
        {submitted ? (
          <div className="institution-success" role="status">
            <span className="institution-success-mark"><Command size={18} /></span>
            <p className="eyebrow">REQUEST RECEIVED</p>
            <h1>Thanks for reaching out.</h1>
            <p>Your college request is waiting for platform review. It will not appear as a registered college until approved and provisioned.</p>
            <Link to="/login" className="button button-primary">Return to sign in <ArrowRight size={16} /></Link>
          </div>
        ) : (
          <>
            <div className="institution-heading">
              <p className="eyebrow">CAMPUSSPHERE FOR COLLEGES</p>
              <h1>Bring your campus into sync.</h1>
              <p>Request a review to set up a private, independently managed college workspace.</p>
            </div>
            <form className="institution-form" onSubmit={(event) => void submit(event)}>
              <div className="institution-form-row">
                <label>College name<input required minLength={2} maxLength={120} value={collegeName} onChange={(event) => setCollegeName(event.target.value)} placeholder="e.g. North Lake Institute" /></label>
                <label>Requested college slug<input required pattern="[a-zA-Z0-9]+(-[a-zA-Z0-9]+)*" maxLength={80} value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="north-lake-institute" /><small>Use lowercase words separated by hyphens.</small></label>
              </div>
              <label>Official email domains<input required value={emailDomains} onChange={(event) => setEmailDomains(event.target.value)} placeholder="northlake.edu, nli.ac.in" /><small>Separate domains with commas. The contact email must use one of these domains.</small></label>
              <div className="institution-form-row">
                <label>Contact name<input required minLength={2} maxLength={120} autoComplete="name" value={contactName} onChange={(event) => setContactName(event.target.value)} placeholder="Your name" /></label>
                <label>Institutional contact email<input required type="email" maxLength={254} autoComplete="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} placeholder="you@northlake.edu" /></label>
              </div>
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="button button-primary institution-submit" type="submit" disabled={working}>{working ? 'Submitting request…' : 'Request college onboarding'} <ArrowRight size={16} /></button>
            </form>
          </>
        )}
      </section>
      <p className="institution-legal">A CampusSphere operator reviews each institution request before creating a college workspace.</p>
    </main>
  )
}
