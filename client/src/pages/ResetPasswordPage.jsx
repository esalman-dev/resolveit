// "Choose a new password" page: where the emailed reset link leads (/reset-password#token=…).

import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { apiFetch, setAccessToken } from '../lib/api.js'

/** Reads the token from the part of the address after "#" (#token=abc → "abc"). */
const tokenFromAddress = () => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? ''

/**
 * The new-password form. Success logs you in.
 * @param onLoggedIn called with the user after the password is set, so App can open the app
 */
function ResetPasswordPage({ onLoggedIn }) {
  const navigate = useNavigate()
  const [token] = useState(tokenFromAddress) // read once, when the page opens
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [linkDead, setLinkDead] = useState(!token) // no token, or the server said it's used up
  const [busy, setBusy] = useState(false)

  // Security: take the token out of the address bar, so it isn't left in the browser's history
  // or on screen for someone looking over your shoulder.
  useEffect(() => {
    if (window.location.hash) navigate('/reset-password', { replace: true })
  }, [navigate])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (password !== again) return setError("The two passwords don't match")
    setBusy(true)
    try {
      const data = await apiFetch('/api/auth/reset-password', { method: 'POST', body: { token, new_password: password } })
      setAccessToken(data.token)
      onLoggedIn(data.user)
    } catch (err) {
      if (/expired or was already used/.test(err.message)) setLinkDead(true)
      else setError(err.message) // e.g. "Password must be at least 8 characters"
    } finally {
      setBusy(false)
    }
  }

  if (linkDead) {
    return (
      <section className="card">
        <h2>Choose a new password</h2>
        <p role="alert">This reset link has expired or was already used.</p>
        <p className="switch">
          <Link to="/forgot-password" className="button-link">Send a new link</Link>
        </p>
      </section>
    )
  }

  return (
    <section className="card">
      <h2>Choose a new password</h2>
      <form onSubmit={handleSubmit}>
        <label>
          New password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
        </label>
        <label>
          Type it again
          <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} required minLength={8} autoComplete="new-password" />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Please wait…' : 'Set password'}
        </button>
      </form>
    </section>
  )
}

export default ResetPasswordPage
