import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { API_BASE, getRememberedUser, setRememberedUser, clearRememberedUser } from '../lib/auth'
import {
  signInWithBiometrics, isWebAuthnSupported,
  biometricUnavailableReason, friendlyWebAuthnError,
} from '../lib/webauthn'
import '../index.css'

// ── SVG Icons ─────────────────────────────────────────────────
const UserIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
    <circle cx="12" cy="7" r="4"/>
  </svg>
)

const LockIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
    <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
  </svg>
)

const EyeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
    <circle cx="12" cy="12" r="3"/>
  </svg>
)

const EyeOffIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
    <line x1="1" y1="1" x2="23" y2="23"/>
  </svg>
)

const ArrowRight = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="5" y1="12" x2="19" y2="12"/>
    <polyline points="12 5 19 12 12 19"/>
  </svg>
)

const AlertIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/>
    <line x1="12" y1="8" x2="12" y2="12"/>
    <line x1="12" y1="16" x2="12.01" y2="16"/>
  </svg>
)

const SparklesIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>
    <path d="M5 3v4"/>
    <path d="M19 17v4"/>
    <path d="M3 5h4"/>
    <path d="M17 19h4"/>
  </svg>
)

// ── Main App ──────────────────────────────────────────────────
export default function App() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [remember, setRemember] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [touched, setTouched] = useState({ username: false, password: false })
  const usernameRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  // Face / fingerprint sign-in. The button is always shown when the browser has
  // the API at all — clicking it explains *why* it can't be used, rather than
  // the option silently not existing.
  const [bioBusy, setBioBusy] = useState(false)
  const [bioNote, setBioNote] = useState('')          // gentle, non-blocking guidance
  const bioSupported = isWebAuthnSupported()

  // Pre-fill the remembered username and focus the password instead.
  useEffect(() => {
    const saved = getRememberedUser()
    if (saved) {
      setUsername(saved)
      setRemember(true)
      requestAnimationFrame(() => document.getElementById('password')?.focus())
    } else {
      usernameRef.current?.focus()
    }
  }, [])

  const handleBiometric = async () => {
    setError(''); setBioNote('')

    // Explain the common blockers before prompting.
    const reason = await biometricUnavailableReason()
    if (reason) { setBioNote(reason); return }

    if (!username.trim()) {
      setBioNote('Enter your username first, then use face or fingerprint.')
      usernameRef.current?.focus()
      return
    }

    setBioBusy(true)
    try {
      const token = await signInWithBiometrics(username.trim())
      if (remember) {
        localStorage.setItem('erp_token', token)
        setRememberedUser(username.trim())
      } else {
        sessionStorage.setItem('erp_token', token)
        clearRememberedUser()
      }
      setSuccess(true)
      setTimeout(() => navigate('/', { replace: true }), 800)
    } catch (e) {
      const msg = friendlyWebAuthnError(e)
      if (msg) setBioNote(msg)          // null = user cancelled; stay quiet
    } finally { setBioBusy(false) }
  }

  const validate = () => {
    if (!username.trim()) return 'Username or email is required.'
    if (!password)        return 'Password is required.'
    if (password.length < 3) return 'Password must be at least 3 characters.'
    return ''
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({ username: true, password: true })
    const err = validate()
    if (err) { setError(err); return }

    setError('')
    setLoading(true)

    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: username, password, remember }),
      })

      if (res.ok) {
        const data = await res.json()
        const token: string = data.token ?? data.Token
        if (remember) {
          localStorage.setItem('erp_token', token)
          setRememberedUser(username.trim())     // pre-fill it next time
        } else {
          sessionStorage.setItem('erp_token', token)
          clearRememberedUser()
        }

        // Everyone lands on the Dashboard; SuperAdmins get Users/Menus in the sidebar.
        setSuccess(true)
        setTimeout(() => {
          navigate('/', { replace: true })
        }, 1200)
      } else {
        const body = await res.json().catch(() => ({}))
        setError(body.message || body.Message || 'Invalid credentials. Please try again.')
      }
    } catch {
      setError('Unable to reach the server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const usernameError = touched.username && !username.trim() ? 'Username is required.' : ''
  const passwordError = touched.password && !password ? 'Password is required.' : ''

  return (
    <>
      {/* Background */}
      <div className="bg-scene">
        <div className="bg-gradient" />
        <div className="grid-lines" />
      </div>

      {/* ── MOBILE STICKY TOP BAR (hidden ≥ 1024px via CSS) ── */}
      <header className="mobile-topbar">
        <div className="brand">
          <div className="brand-logo sm">T</div>
          <div className="brand-text">
            <span className="brand-name">TIDS ERP</span>
            <span className="brand-tagline">AI-Powered Platform</span>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <div className="page-layout">

        {/* ── LEFT PANEL ── */}
        <div className="left-panel mesh-panel">
          
          {/* Animated Background Mesh */}
          <div className="mesh-gradient">
            <div className="mesh-blob blob-1"></div>
            <div className="mesh-blob blob-2"></div>
            <div className="mesh-blob blob-3"></div>
          </div>
          
          {/* Glass Geometry Elements */}
          <div className="glass-geometry">
            <div className="glass-circle float-1"></div>
            <div className="glass-card float-2"></div>
            <div className="glass-pill float-3"></div>
          </div>

          <div className="mesh-content-overlay">
            <div className="brand brand-mesh">
              <div className="brand-logo">T</div>
              <div className="brand-text">
                <span className="brand-name">TIDS ERP</span>
                <span className="brand-tagline">Intelligent Enterprise Hub</span>
              </div>
            </div>
            
            {/* Orbiting AI Core */}
            <div className="orbit-scene">
              <div className="ai-robot-glow"></div>

              {/* Rotating orbit rings with module nodes */}
              <div className="orbit orbit-a">
                <span className="orbit-node node-1">📊</span>
                <span className="orbit-node node-2">💳</span>
              </div>
              <div className="orbit orbit-b">
                <span className="orbit-node node-3">📦</span>
                <span className="orbit-node node-4">👥</span>
              </div>

              {/* Central glowing AI core */}
              <div className="ai-core">
                <span className="core-ring"></span>
                <span className="core-pulse"></span>
                <SparklesIcon />
              </div>

              {/* Floating glass stat cards */}
              <div className="stat-card stat-card-1">
                <span className="stat-value">99.9%</span>
                <span className="stat-label">Uptime</span>
              </div>
              <div className="stat-card stat-card-2">
                <span className="stat-value">+66%</span>
                <span className="stat-label">Growth</span>
              </div>
            </div>
          </div>
        </div>

        {/* Vertical Divider */}
        <div className="divider" />

        {/* ── RIGHT PANEL ── */}
        <div className="right-panel">

          <div className="signin-card">
            <div className="card-glass">
              
              {/* Form Header */}
              <div className="form-header">
                <div className="form-logo">T</div>
                <h2 className="form-title">Welcome back</h2>
                <p className="form-subtitle">Sign in to your TIDS ERP account</p>
              </div>

              {/* Alert */}
              {error && (
                <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
                  <AlertIcon />
                  {error}
                </div>
              )}
              

              {/* Sign-in Form */}
              <form className="form" onSubmit={handleSubmit} noValidate>

                {/* Username */}
                <div className="field">
                  <label className="field-label" htmlFor="username">
                    Username or Email
                  </label>
                  <div className="field-input-wrapper">
                    <span className="field-icon"><UserIcon /></span>
                    <input
                      id="username"
                      ref={usernameRef}
                      type="text"
                      className="field-input"
                      placeholder="you@company.com"
                      value={username}
                      autoComplete="username"
                      onChange={e => { setUsername(e.target.value); setError('') }}
                      onBlur={() => setTouched(t => ({ ...t, username: true }))}
                      disabled={loading || success}
                    />
                  </div>
                  {usernameError && (
                    <span className="field-error"><AlertIcon />{usernameError}</span>
                  )}
                </div>

                {/* Password */}
                <div className="field">
                  <label className="field-label" htmlFor="password">
                    Password
                  </label>
                  <div className="field-input-wrapper">
                    <span className="field-icon"><LockIcon /></span>
                    <input
                      id="password"
                      type={showPass ? 'text' : 'password'}
                      className="field-input"
                      placeholder="Enter your password"
                      value={password}
                      autoComplete="current-password"
                      onChange={e => { setPassword(e.target.value); setError('') }}
                      onBlur={() => setTouched(t => ({ ...t, password: true }))}
                      disabled={loading || success}
                      style={{ paddingRight: '3rem' }}
                    />
                    <button
                      type="button"
                      className="toggle-password"
                      onClick={() => setShowPass(v => !v)}
                      tabIndex={-1}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                    >
                      {showPass ? <EyeOffIcon /> : <EyeIcon />}
                    </button>
                  </div>
                  {passwordError && (
                    <span className="field-error"><AlertIcon />{passwordError}</span>
                  )}
                </div>

                {/* Options Row */}
                <div className="form-options">
                  <label className="remember">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={e => setRemember(e.target.checked)}
                    />
                    <span>Remember me</span>
                  </label>
                  <a href="#" className="forgot-link">Forgot password?</a>
                </div>

                {/* Submit */}
                <button
                  id="btn-signin"
                  type="submit"
                  className="btn-submit"
                  disabled={loading || success}
                >
                  <span className="btn-content">
                    {loading ? (
                      <>
                        <div className="spinner" />
                        Authenticating…
                      </>
                    ) : success ? (
                      'signed in!'
                    ) : (
                      <>
                        Sign In to TIDS ERP
                        <ArrowRight />
                      </>
                    )}
                  </span>
                </button>
              </form>

              {/* Face / fingerprint. Always offered when the browser has the API —
                  clicking explains any blocker instead of the option vanishing. */}
              {bioSupported && (
                <>
                  <div className="bio-divider"><span>or</span></div>
                  <button
                    type="button"
                    className="btn-biometric"
                    onClick={handleBiometric}
                    disabled={bioBusy || loading || success}
                  >
                    {bioBusy ? (
                      <><div className="spinner" /> Waiting for Windows Hello…</>
                    ) : (
                      <>
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 11a2 2 0 0 0-2 2v1a2 2 0 0 0 4 0v-1a2 2 0 0 0-2-2Z"/>
                          <path d="M6.5 9a5.5 5.5 0 0 1 11 0v5a5.5 5.5 0 0 1-.4 2"/>
                          <path d="M3 9a9 9 0 0 1 18 0v5"/>
                          <path d="M9 20a9 9 0 0 0 6-2"/>
                        </svg>
                        Sign in with Face or Fingerprint
                      </>
                    )}
                  </button>

                  {/* Guidance, not a failure — the user still has their password. */}
                  {bioNote && (
                    <div className="bio-note">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>
                      </svg>
                      <span>{bioNote}</span>
                    </div>
                  )}
                </>
              )}

              {/* Footer */}
              <div className="form-footer">
                New to TIDS ERP?&nbsp;
                <a href="#" onClick={e => e.preventDefault()}>
                  Contact your administrator
                </a>
              </div>
            </div>
          </div>
        </div>

      </div>
    </>
  )
}
