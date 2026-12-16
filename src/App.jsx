import { lazy, Suspense } from 'react'
import { createBrowserRouter, RouterProvider, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { AnimatePresence, domAnimation, LazyMotion, MotionConfig } from 'framer-motion'
import * as motion from 'framer-motion/m'
import Landing from '@pages/Landing'
import ThemeProvider from '@context/ThemeProvider'

const Login = lazy(() => import('@pages/Auth').then((pages) => ({ default: pages.Login })))
const Register = lazy(() => import('@pages/Auth').then((pages) => ({ default: pages.Register })))
const Dashboard = lazy(() => import('@pages/Dashboard'))
const EditorRoute = lazy(() => import('@pages/Editor/EditorRoute'))

const PageTransition = ({ children }) => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    transition={{ duration: 0.15 }}
    className="min-h-screen w-full"
  >
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm">Loading studio...</div>}>
      {children}
    </Suspense>
  </motion.div>
)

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
        <Route path="/app/:projectId?" element={<PageTransition><EditorRoute /></PageTransition>} />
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
      <LazyMotion features={domAnimation} strict>
        <MotionConfig reducedMotion="user">
          <a className="skip-link" href="#main-content">Skip to main content</a>
          <RouterProvider router={router} />
        </MotionConfig>
      </LazyMotion>
    </ThemeProvider>
  )
}

export default App
