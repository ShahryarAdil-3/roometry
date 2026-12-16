import { lazy, useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '@appFirebase/firebase'

const Editor = lazy(() => import('./Editor'))

export default function EditorRoute() {
  const location = useLocation()
  const [access, setAccess] = useState(() => {
    if (auth?.currentUser) return 'authenticated'
    if (auth) return 'pending'
    return window.localStorage.getItem('roometry_guest_mode') === 'true' ? 'guest' : 'unauthenticated'
  })

  useEffect(() => {
    if (!auth) return undefined
    return onAuthStateChanged(auth, (user) => {
      const isGuest = window.localStorage.getItem('roometry_guest_mode') === 'true'
      setAccess(user ? 'authenticated' : isGuest ? 'guest' : 'unauthenticated')
    })
  }, [])

  if (access === 'pending') return null
  if (access === 'unauthenticated') {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }
  return <Editor />
}
