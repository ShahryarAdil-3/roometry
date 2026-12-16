// Authentication pages (login / register) — modern studio layout
import React, { useState } from 'react'
import { AnimatePresence, useReducedMotion } from 'framer-motion'
import * as motion from 'framer-motion/m'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth'
import { auth, firebaseConfigError } from '@appFirebase/firebase'
import ThemeToggle from '@components/ThemeToggle'
import Brand from '@components/Brand'
import { EASE_OUT } from '../../motion/tokens'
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
      transition={{ duration: 0.28, ease: EASE_OUT }}
    >
      <aside className="auth-story-panel">
        <Link to="/" className="auth-brand">
          <Brand />
        </Link>
        <motion.div
          className="auth-story-copy"
          {...(reduceMotion
            ? {}
            : {
                initial: { opacity: 0, x: -14 },
                animate: { opacity: 1, x: 0 },
                transition: { duration: 0.55, delay: 0.08, ease: EASE_OUT },
              })}
        >
          <p className="auth-story-title">
            Draw the room once. Walk it in 3D.
          </p>
          <ul>
            <li>Draw rooms to scale, or import a floor plan image.</li>
            <li>Place furniture in 2D and see the same layout in 3D.</li>
            <li>Signed-in projects are saved to your account and open on your other devices.</li>
          </ul>
        </motion.div>
        <p className="auth-story-footer">Roometry — a browser floor planner for homes, studies and small offices.</p>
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
          initial={reduceMotion ? false : { y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.04, duration: 0.55, ease: EASE_OUT }}
        >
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
    <AuthShell title="Sign in to Roometry." subtitle="Open the projects saved to your account.">
      <form onSubmit={handleLogin} className="space-y-3" noValidate>
        <AnimatePresence>
          {error ? (
            <motion.div
              key="error"
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -4, transition: { duration: 0.14 } }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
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

        <div className="auth-divider">
          <div className="auth-divider-line" />
          <span className="auth-divider-label">or</span>
        </div>

        <button
          type="button"
          onClick={handleGuestMode}
          className="auth-guest-button"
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
      subtitle="Create an account to save your projects to the cloud."
      isRegister
    >
      <form onSubmit={handleRegister} className="space-y-3" noValidate>
        <AnimatePresence>
          {error ? (
            <motion.div
              key="error"
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -4, transition: { duration: 0.14 } }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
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

        <div className="auth-divider">
          <div className="auth-divider-line" />
          <span className="auth-divider-label">or</span>
        </div>

        <button
          type="button"
          onClick={handleGuestMode}
          className="auth-guest-button"
        >
          Continue as guest
        </button>
      </form>
    </AuthShell>
  )
}