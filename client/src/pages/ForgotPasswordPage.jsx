// "Forgot password?" page: type your email, and the server emails a reset link.

import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { apiFetch } from '../lib/api.js'

/**
 * The "Reset your password" card. Opened from the login form's "Forgot password?" link, which
 * passes along any email already typed there.
 */
function ForgotPasswordPage() {
  const location = useLocation()
  const [email, setEmail] = useState(location.state?.email ?? '')
  const [sentTo, setSentTo] = useState('') // the address the link was sent to, once sent
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await apiFetch('/api/auth/forgot-password', { method: 'POST', body: { email } })
      setSentTo(email.trim())
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card">
      <h2>Reset your password</h2>
      {sentTo ? (
        // Security: the same words whether or not the email has an account (the server can't
        // tell us either, on purpose).
        <p role="status">
          If an account exists for <strong>{sentTo}</strong>, we've sent it a link. It works for 30
          minutes. Check your spam folder too.
        </p>
      ) : (
        <form onSubmit={handleSubmit}>
          <p className="hint">Type the email you log in with, and we'll send you a link to choose a new password.</p>
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Sending…' : 'Send reset link'}
          </button>
        </form>
      )}
      <p className="switch">
        <Link to="/login" className="button-link">Back to log in</Link>
      </p>
    </section>
  )
}

export default ForgotPasswordPage
