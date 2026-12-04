import { lazy, Suspense, useEffect, useState } from 'react'
import { createBrowserRouter, RouterProvider, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { onAuthStateChanged } from 'firebase/auth'

// Editor is loaded on demand: it pulls in the scene store, the DOM/SVG
// planner and the three.js scene, none of which the public pages need.
// Import pages directly instead of from the @pages barrel, because the
// barrel would pull the editor (and its dependencies) into the entry chunk.
import Landing from '@pages/Landing'
import { Login, Register } from '@pages/Auth'
import Dashboard from '@pages/Dashboard'
import ThemeProvider from '@context/ThemeProvider'
import { auth } from '@appFirebase/firebase'

const Editor = lazy(() => import('@pages/Editor'))

const PageTransition = ({ children }) => {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="min-h-screen w-full"
    >
      {children}
    </motion.div>
  )
}

const EditorRoute = () => {
  const location = useLocation()
  const [access, setAccess] = useState(() => {
    if (auth?.currentUser) return 'authenticated'
    if (auth) return 'pending'
    return window.localStorage.getItem('roometry_guest_mode') === 'true' ? 'guest' : 'unauthenticated'
  })

  useEffect(() => {
    if (!auth) return undefined

    return onAuthStateChanged(auth, (user) => {
      if (user) {
        setAccess('authenticated')
        return
      }

      const isGuest = window.localStorage.getItem('roometry_guest_mode') === 'true'
      setAccess(isGuest ? 'guest' : 'unauthenticated')
    })
  }, [])

  if (access === 'pending') {
    return null
  }

  if (access === 'unauthenticated') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    )
  }

  return (
    <PageTransition>
      <Suspense
        fallback={(
          <div className="flex min-h-screen items-center justify-center bg-[#faf7f4] text-sm text-[#6a5645]">
            Loading studio...
          </div>
        )}
      >
        <Editor />
      </Suspense>
    </PageTransition>
  )
}

const AnimatedRoutes = () => {
  const location = useLocation()

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname.startsWith('/app') ? '/app' : location.pathname}>
        <Route path="/" element={<PageTransition><Landing /></PageTransition>} />
        <Route path="/login" element={<PageTransition><Login /></PageTransition>} />
        <Route path="/register" element={<PageTransition><Register /></PageTransition>} />
        <Route path="/dashboard" element={<PageTransition><Dashboard /></PageTransition>} />
        <Route path="/projects" element={<Navigate to="/dashboard" replace />} />
        <Route path="/app/:projectId?" element={<EditorRoute />} />
        <Route path="/projects/:projectId" element={<ProjectRouteAlias />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
  )
}

const ProjectRouteAlias = () => {
  const { projectId } = useParams()
  return <Navigate to={`/app/${encodeURIComponent(projectId)}`} replace />
}

const router = createBrowserRouter([{ path: '*', element: <AnimatedRoutes /> }])

function App() {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <a className="skip-link" href="#main-content">Skip to main content</a>
        <RouterProvider router={router} />
      </MotionConfig>
    </ThemeProvider>
  )
}

export default App