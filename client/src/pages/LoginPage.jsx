// Login page: one form for both "log in" and "create account", plus Sign in with Google and the
// "Forgot password?" link.

import { useState } from 'react'
import { Link } from 'react-router'
import { apiFetch, setAccessToken } from '../lib/api.js'
import GoogleButton from '../components/GoogleButton.jsx'
import DemoButtons from '../components/DemoButtons.jsx'

/**
 * The login / create-account form.
 * @param onLoggedIn called with the user after success, so App can switch screens
 * @param startMode 'login' (default) or 'register', for the home page's "Create an account"
 * @param site the live-site switches: demo (show Try as… buttons), signup (allow Create an account)
 */
function LoginPage({ onLoggedIn, startMode = 'login', site = { demo: false, signup: true } }) {
  const [mode, setMode] = useState(startMode) // 'login' or 'register'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false) // disables the button so it can't be double-clicked

  const isRegister = mode === 'register'

  async function handleSubmit(e) {
    e.preventDefault() // stop the browser's default full-page form submit
    setError('')
    setBusy(true)
    try {
      const data = await apiFetch(`/api/auth/${mode}`, {
        method: 'POST',
        body: isRegister ? { name, email, password } : { email, password },
      })
      setAccessToken(data.token)
      onLoggedIn(data.user)
    } catch (err) {
      setError(err.message) // show the server's message, e.g. "Invalid email or password"
    } finally {
      setBusy(false)
    }
  }

  function switchMode() {
    setMode(isRegister ? 'login' : 'register')
    setError('')
  }

  return (
    <section className="card">
      <h2>{isRegister ? 'Create an account' : 'Log in'}</h2>

      <form onSubmit={handleSubmit}>
        {isRegister && (
          <label>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          </label>
        )}
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={isRegister ? 8 : undefined}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
          />
        </label>
        {!isRegister && (
          // Takes the email typed so far along, so it doesn't need typing twice.
          <Link to="/forgot-password" state={{ email }} className="forgot-link">Forgot password?</Link>
        )}

        {error && <p className="error" role="alert">{error}</p>}

        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Please wait…' : isRegister ? 'Create account' : 'Log in'}
        </button>
      </form>

      <GoogleButton onLoggedIn={onLoggedIn} />

      {site.demo && (
        <div className="login-demo">
          <div className="divider"><span>or try the demo</span></div>
          <DemoButtons onLoggedIn={onLoggedIn} />
        </div>
      )}

      {/* Sign-up can be switched off on the live site (the demo buttons instead). */}
      {(site.signup || isRegister) && (
        <p className="switch">
          {isRegister ? 'Already have an account?' : 'New to ResolveIT?'}{' '}
          <button type="button" className="link" onClick={switchMode}>
            {isRegister ? 'Log in' : 'Create an account'}
          </button>
        </p>
      )}
    </section>
  )
}

export default LoginPage
