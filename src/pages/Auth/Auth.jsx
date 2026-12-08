// Authentication pages (login / register) — modern studio layout
import React, { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth'
import { auth, firebaseConfigError } from '@appFirebase/firebase'
import ThemeToggle from '@components/ThemeToggle'
import Brand from '@components/Brand'
import './Auth.css'

const AuthField = ({ icon: Icon, label, type = 'text', showToggle, showPassword, onTogglePassword, ...props }) => {
  return (
    <label className="auth-field">
      <span className="auth-field-label">
        {React.createElement(Icon, { size: 14 })}
        {label}
      </span>
      <span className="auth-field-control">
        <input
          {...props}
          type={showToggle ? (showPassword ? 'text' : 'password') : type}
          className="auth-field-input"
        />
        {showToggle ? (
          <button
            type="button"
            className="auth-password-toggle"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            onClick={onTogglePassword}
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        ) : null}
      </span>
    </label>
  )
}

const AuthShell = ({ title, subtitle, children, isRegister }) => {
  const location = useLocation()
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      className="auth-page"
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.45 }}
    >
      <aside className="auth-story-panel">
        <Link to="/" className="auth-brand auth-brand-light">
          <Brand />
        </Link>
        <div className="auth-story-copy">
          <p className="auth-eyebrow">From plan to presence</p>
          <p className="auth-story-title">
            Draw the room once. Walk it the same afternoon.
          </p>
          <ul>
            <li>Snapped walls, real metres, no sketch guesswork.</li>
            <li>Furniture stays on the same coordinates in 3D.</li>
            <li>Projects save to your account across devices.</li>
          </ul>
        </div>
        <p className="auth-story-footer">A studio for floor plans, not a moodboard.</p>
      </aside>

      <main className="auth-main" id="main-content" tabIndex={-1}>
        <Link to="/" className="auth-mobile-home" aria-label="Back to the Roometry home page">
          <Brand />
        </Link>
        <div className="auth-theme-toggle">
          <ThemeToggle />
        </div>

        <motion.div
          className="auth-card"
          initial={reduceMotion ? false : { y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.08, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <p className="auth-card-eyebrow">
            {isRegister ? 'Your next chapter' : 'Welcome back'}
          </p>
          <h1>{title}</h1>
          <p className="auth-card-subtitle">{subtitle}</p>

          <div className="auth-card-form">{children}</div>
          <p className="auth-storage-note">
            An account saves your projects to the cloud. Guest projects stay only in this browser and are removed if you clear browser data.
          </p>

          <p className="auth-switch">
            {isRegister ? (
              <>
                Already have an account?{' '}
                <Link to="/login" state={location.state}>
                  Sign in
                </Link>
              </>
            ) : (
              <>
                New here?{' '}
                <Link to="/register" state={location.state}>
                  Create an account
                </Link>
              </>
            )}
          </p>
        </motion.div>
      </main>
    </motion.div>
  )
}

export const Login = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const reduceMotion = useReducedMotion()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(firebaseConfigError ?? '')
  const [submitting, setSubmitting] = useState(false)

  const handleLogin = async (event) => {
    event.preventDefault()
    if (!auth) {
      setError(firebaseConfigError)
      return
    }
    setError('')
    setSubmitting(true)

    try {
      await signInWithEmailAndPassword(auth, email, password)
      const destination = location.state?.from && location.state.from !== '/login'
        ? location.state.from
        : '/dashboard'
      navigate(destination, { replace: true })
    } catch (loginError) {
      setError(loginError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleGuestMode = () => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
    const destination = location.state?.from && location.state.from !== '/login'
      ? location.state.from
      : '/app'
    navigate(destination, { replace: true })
  }

  return (
    <AuthShell title="Return to the plan." subtitle="Sign in and continue shaping your spaces.">
      <form onSubmit={handleLogin} className="space-y-3" noValidate>
        <AnimatePresence>
          {error ? (
            <motion.div
              key="error"
              initial={reduceMotion ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
              className="auth-error"
              role="alert"
            >
              {error}
            </motion.div>
          ) : null}
        </AnimatePresence>

        <AuthField
          icon={Mail}
          label="Email"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          required
        />

        <AuthField
          icon={Lock}
          label="Password"
          type="password"
          placeholder="Enter your password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          showToggle
          showPassword={showPassword}
          onTogglePassword={() => setShowPassword((v) => !v)}
          required
        />

        <button
          type="submit"
          disabled={submitting}
          className="auth-submit-button"
        >
          {submitting ? 'Signing in…' : 'Sign in'}
          <ArrowRight size={16} />
        </button>

        <div className="auth-divider relative py-1 text-center text-xs uppercase tracking-[0.2em]">
          <span className="auth-divider-label relative z-10 px-2">or</span>
          <div className="auth-divider-line" />
        </div>

        <button
          type="button"
          onClick={handleGuestMode}
          className="auth-guest-button inline-flex h-12 w-full items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors"
        >
          Continue as guest
        </button>
      </form>
    </AuthShell>
  )
}

export const Register = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const reduceMotion = useReducedMotion()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(firebaseConfigError ?? '')
  const [submitting, setSubmitting] = useState(false)

  const handleRegister = async (event) => {
    event.preventDefault()
    if (!auth) {
      setError(firebaseConfigError)
      return
    }
    setError('')
    setSubmitting(true)

    try {
      await createUserWithEmailAndPassword(auth, email, password)
      const destination = location.state?.from && location.state.from !== '/login'
        ? location.state.from
        : '/dashboard'
      navigate(destination, { replace: true })
    } catch (registerError) {
      setError(registerError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleGuestMode = () => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
    const destination = location.state?.from && location.state.from !== '/login'
      ? location.state.from
      : '/app'
    navigate(destination, { replace: true })
  }

  return (
    <AuthShell
      title="Create your account."
      subtitle="Register to save projects across devices."
      isRegister
    >
      <form onSubmit={handleRegister} className="space-y-3" noValidate>
        <AnimatePresence>
          {error ? (
            <motion.div
              key="error"
              initial={reduceMotion ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
              className="auth-error"
              role="alert"
            >
              {error}
            </motion.div>
          ) : null}
        </AnimatePresence>

        <AuthField
          icon={Mail}
          label="Email"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          required
        />

        <AuthField
          icon={Lock}
          label="Password"
          type="password"
          placeholder="At least 6 characters"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="new-password"
          minLength={6}
          showToggle
          showPassword={showPassword}
          onTogglePassword={() => setShowPassword((v) => !v)}
          required
        />

        <button
          type="submit"
          disabled={submitting}
          className="auth-submit-button"
        >
          {submitting ? 'Creating account…' : 'Create account'}
          <ArrowRight size={16} />
        </button>

        <div className="auth-divider relative py-1 text-center text-xs uppercase tracking-[0.2em]">
          <span className="auth-divider-label relative z-10 px-2">or</span>
          <div className="auth-divider-line" />
        </div>

        <button
          type="button"
          onClick={handleGuestMode}
          className="auth-guest-button inline-flex h-12 w-full items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors"
        >
          Continue as guest
        </button>
      </form>
    </AuthShell>
  )
}