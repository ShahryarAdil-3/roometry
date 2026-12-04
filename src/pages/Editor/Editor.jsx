import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, Suspense, lazy } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  LayoutGrid,
  Eye,
  Save,
  Undo,
  Redo,
  HelpCircle,
  ChevronLeft,
  X,
} from 'lucide-react'
import {
  DEFAULT_ROOM_DIMENSIONS,
  getSceneStorageError,
  subscribeSceneStorageError,
  useActiveRoom,
  useSceneStore,
} from '@store/useSceneStore'
import { SceneControls } from '@components/layout/Sidebar'
import CanvasErrorBoundary from '@components/canvas/CanvasErrorBoundary'
import EditorOnboarding, { ONBOARDING_STORAGE_KEY } from '@components/EditorOnboarding'
import HelpModal from '@components/HelpModal'
import ThemeToggle from '@components/ThemeToggle'
import { auth } from '@appFirebase/firebase'
import { fetchProjectSnapshot, saveProjectSnapshot } from '@appFirebase/projects'
import { applyProjectSnapshot, createProjectSnapshot } from '@utils/projectSnapshot'
import { readGuestProjects, upsertGuestProject } from '@utils/projectStorage'
import '../../styles/editor-ui.css'
import './Editor.css'

// The 2D planner and the three.js scene are by far the heaviest parts of the
// app; load them only when the editor actually mounts a canvas.
const Canvas2D = lazy(() => import('@components/canvas/Canvas2D'))
const Canvas3D = lazy(() => import('@components/canvas/Canvas3D'))

const GUEST_MODE_STORAGE_KEY = 'roometry_guest_mode'

const deriveProjectName = (snapshot) => {
  const selected = snapshot.floorPlan.rooms.find((room) => room.id === snapshot.floorPlan.selectedRoomId)
  if (selected?.name) return selected.name
  if (snapshot.floorPlan.rooms[0]?.name) return snapshot.floorPlan.rooms[0].name
  return `Project ${new Date().toLocaleDateString()}`
}

// ── Floating toast status bar ─────────────────────────────────────────────
const StatusBar = ({ message, type = 'info', onClose }) => {
  const colors = {
    info: '#c07a45',
    saving: '#c07a45',
    success: '#22c55e',
    error: '#dc2626',
    warning: '#f59e0b',
  }

  return (
    <AnimatePresence>
      {message && (
        <motion.div
          initial={{ x: 60, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 60, opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="editor-status-bar"
          style={{ borderColor: colors[type] }}
          role="status"
          aria-live="polite"
        >
          <span style={{ color: colors[type] }}>{message}</span>
          <button className="editor-status-bar-close" onClick={onClose} aria-label="Dismiss status message">
            <X size={14} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// ── Animated side panel ───────────────────────────────────────────────────
const SidePanel = ({ children, isOpen, onToggle, title }) => {
  return (
    <div className={`editor-side-panel ${isOpen ? 'open' : 'closed'}`}>
      <div className="editor-side-panel-header">
        <motion.h2
          initial={false}
          animate={{ opacity: isOpen ? 1 : 0 }}
          transition={{ duration: 0.2 }}
        >
          {title}
        </motion.h2>
        {/* Rotate: 0 = pointing left (collapse), 180 = pointing right (expand) */}
        <motion.button
          className="editor-side-panel-toggle"
          aria-label={isOpen ? 'Collapse scene controls' : 'Expand scene controls'}
          aria-expanded={isOpen}
          aria-controls="editor-scene-controls"
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          onClick={onToggle}
          initial={false}
          animate={{ rotate: isOpen ? 0 : 180 }}
          transition={{ duration: 0.3 }}
        >
          <ChevronLeft size={18} />
        </motion.button>
      </div>

      <motion.div
        className="editor-side-panel-content"
        id="editor-scene-controls"
        inert={!isOpen}
        initial={false}
        animate={{ opacity: isOpen ? 1 : 0, y: isOpen ? 0 : 10 }}
        transition={{ duration: 0.2, delay: isOpen ? 0.1 : 0 }}
      >
        {children}
      </motion.div>
    </div>
  )
}

// ── Header ────────────────────────────────────────────────────────────────
const EditorHeader = ({
  projectName,
  onBack,
  backDisabled,
  loading,
  onSave,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  saveStatus,
  onHelp,
  helpButtonRef,
  is3DMode,
  onToggleMode,
  onToggleSidebar,
  isSidebarOpen,
}) => {
  return (
    <motion.header
      initial={{ y: -100, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="editor-header"
    >
      <div className="editor-header-left">
        <motion.button
          type="button"
          className="editor-menu-btn editor-back-btn"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={onBack}
          disabled={backDisabled}
          aria-label="Back to dashboard"
          title={backDisabled ? 'Saving — wait a moment' : 'Back to dashboard (saves first)'}
        >
          <ChevronLeft size={20} />
          <span>Dashboard</span>
        </motion.button>

        <motion.button
          className="editor-menu-btn"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={onToggleSidebar}
          aria-label="Scene controls menu"
          aria-expanded={isSidebarOpen}
          aria-controls="editor-scene-controls"
        >
          <LayoutGrid size={20} />
          {isSidebarOpen && <span>Menu</span>}
        </motion.button>

        <div className="editor-header-title">
          <motion.h1
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
          >
            {projectName}
          </motion.h1>
          <motion.div
            className="editor-header-meta"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
          >
            <span className="editor-header-mode">{is3DMode ? '3D View' : '2D Plan'}</span>
            <span
              className={`editor-save-status ${saveStatus.tone}`}
              role="status"
              aria-live="polite"
            >
              {saveStatus.label}
            </span>
          </motion.div>
        </div>
      </div>

      <div className="editor-header-right">
        <motion.div
          className="editor-header-actions"
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.3 }}
        >
          <motion.button
            className="editor-action-btn"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl/Cmd+Z)"
          >
            <Undo size={16} />
            <span>Undo</span>
          </motion.button>

          <motion.button
            className="editor-action-btn"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl/Cmd+Shift+Z)"
          >
            <Redo size={16} />
            <span>Redo</span>
          </motion.button>

          <motion.button
            className="editor-action-btn editor-action-btn-primary"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onSave}
            disabled={loading || saveStatus.tone === 'saving'}
            title="Save project (Ctrl/Cmd+S)"
          >
            <Save size={16} />
            <span>Save</span>
          </motion.button>
        </motion.div>

        <motion.div
          className="editor-header-controls"
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.4 }}
        >
          <ThemeToggle />
          {/* Active class highlights the button to show which mode is on */}
          <motion.button
            className={is3DMode ? 'editor-mode-toggle-btn active' : 'editor-mode-toggle-btn'}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onToggleMode}
            disabled={loading}
            aria-label={is3DMode ? 'Switch to 2D planner' : 'Switch to 3D view'}
          >
            {is3DMode ? <LayoutGrid size={18} /> : <Eye size={18} />}
            <span>{is3DMode ? '2D' : '3D'}</span>
          </motion.button>
          <motion.button
            className="editor-help-btn"
            ref={helpButtonRef}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onHelp}
            aria-label="Help"
            title="Help (?)"
          >
            <HelpCircle size={18} />
          </motion.button>
        </motion.div>
      </div>
    </motion.header>
  )
}

// ── Canvas container with loading animation ───────────────────────────────
const CanvasContainer = ({ children, isLoading, is3DMode }) => {
  if (isLoading) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="editor-canvas-loading"
      >
        <motion.div
          className="editor-loading-spinner"
          animate={{ rotate: 360 }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
        >
          <div className="editor-loading-spinner-inner" />
        </motion.div>
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          Loading {is3DMode ? '3D' : '2D'} environment…
        </motion.p>
      </motion.div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="editor-canvas-container"
      style={{ height: '100%' }}
    >
      <div style={{ width: '100%', height: '100%' }}>
        <Suspense fallback={null}>
          {children}
        </Suspense>
      </div>
    </motion.div>
  )
}

// ── Main Editor component ─────────────────────────────────────────────────
function Editor() {
  const navigate = useNavigate()
  const location = useLocation()
  const { projectId: routeProjectId } = useParams()

  const cameraMode = useSceneStore((state) => state.cameraMode)
  const cameraPresets = useSceneStore((state) => state.cameraPresets)
  const activeRoom = useActiveRoom()
  const room = activeRoom ?? DEFAULT_ROOM_DIMENSIONS
  const floorPlan = useSceneStore((state) => state.floorPlan)
  const uiMode = useSceneStore((state) => state.floorPlan.uiMode)
  const is3DMode = uiMode === 'visualize'
  const selectRoom = useSceneStore((state) => state.selectRoom)
  const setCameraMode = useSceneStore((state) => state.setCameraMode)
  const setUiMode = useSceneStore((state) => state.setUiMode)
  const resetScene = useSceneStore((state) => state.resetScene)
  const undo = useSceneStore((state) => state.undo)
  const redo = useSceneStore((state) => state.redo)
  const clearHistory = useSceneStore((state) => state.clearHistory)
  const canUndo = useSceneStore((state) => state.history.past.length > 0)
  const canRedo = useSceneStore((state) => state.history.future.length > 0)
  const isDirty = useSceneStore((state) => state.documentRevision > state.lastSavedRevision)

  const derivedProjectName = useSceneStore((state) => {
    const fp = state.floorPlan
    const selected = fp.rooms.find((r) => r.id === fp.selectedRoomId)
    return selected?.name ?? fp.rooms[0]?.name ?? null
  })

  const queryProjectId = useMemo(() => {
    const params = new URLSearchParams(location.search)
    return routeProjectId ?? params.get('id')
  }, [location.search, routeProjectId])

  const planFocusRadius = useMemo(() => {
    const base = Math.hypot(room.width, room.depth) / 2

    if (!activeRoom || floorPlan.rooms.length === 0) {
      return base
    }

    const centerX = activeRoom.x + activeRoom.width / 2
    const centerZ = activeRoom.z + activeRoom.depth / 2

    return floorPlan.rooms.reduce((max, item) => {
      const dx = Math.max(Math.abs(item.x - centerX), Math.abs(item.x + item.width - centerX))
      const dz = Math.max(Math.abs(item.z - centerZ), Math.abs(item.z + item.depth - centerZ))
      return Math.max(max, Math.hypot(dx, dz))
    }, base)
  }, [activeRoom, floorPlan.rooms, room.depth, room.width])

  const activePreset = useMemo(() => {
    const base = cameraPresets[cameraMode] ?? cameraPresets.orbit

    if (uiMode !== 'visualize') {
      return base
    }

    if (cameraMode === 'firstPerson') {
      const eye = Math.max(1.3, Math.min(1.8, room.height - 0.25))
      return {
        ...base,
        position: [0, eye, 0],
        target: [0, eye, -1],
      }
    }

    if (cameraMode === 'orbit') {
      return {
        ...base,
        position: [planFocusRadius * 0.95, Math.max(2.2, room.height * 0.85), planFocusRadius * 1.25],
        target: [0, Math.min(1.6, room.height * 0.55), 0],
      }
    }

    if (cameraMode === 'top') {
      return {
        ...base,
        position: [0, Math.max(10, planFocusRadius * 2.6), 0.001],
        target: [0, 0, 0],
      }
    }

    return base
  }, [cameraMode, cameraPresets, planFocusRadius, room.height, uiMode])

  const [authUser, setAuthUser] = useState(() => auth?.currentUser ?? null)
  const [activeProjectId, setActiveProjectId] = useState(queryProjectId)
  const [isProjectLoading, setIsProjectLoading] = useState(true)
  const [saveState, setSaveState] = useState('idle')
  const [savePhase, setSavePhase] = useState('idle')
  const [saveMessage, setSaveMessage] = useState('')
  const storageError = useSyncExternalStore(subscribeSceneStorageError, getSceneStorageError)
  const [helpTab, setHelpTab] = useState(null)
  const [showOnboarding, setShowOnboarding] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) !== 'done'
  })
  const helpButtonRef = useRef(null)
  const [projectName, setProjectName] = useState(
    () => derivedProjectName ?? 'Untitled Project',
  )
  const [guestModePreference] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.localStorage.getItem(GUEST_MODE_STORAGE_KEY) === 'true'
  })

  const [isSidebarOpen, setIsSidebarOpen] = useState(true)

  const isGuestMode = guestModePreference && !authUser

  const statusClearTimeoutRef = useRef(null)
  const saveInFlightRef = useRef(null)
  const documentSessionRef = useRef(null)
  const performSaveRef = useRef(null)
  const activeProjectIdRef = useRef(activeProjectId)
  const projectNameRef = useRef(projectName)
  const isGuestModeRef = useRef(isGuestMode)
  const authUserRef = useRef(authUser)

  useEffect(() => {
    activeProjectIdRef.current = activeProjectId
    projectNameRef.current = projectName
    isGuestModeRef.current = isGuestMode
    authUserRef.current = authUser
  }, [activeProjectId, authUser, isGuestMode, projectName])

  useEffect(() => {
    const identity = authUser?.uid ?? (isGuestMode ? 'guest' : null)
    const previous = documentSessionRef.current
    // The first save changes the URL, not the document being edited.
    if (previous?.ready && previous.identity === identity && previous.projectId === queryProjectId) {
      return undefined
    }

    const session = { identity, projectId: queryProjectId, ready: false }
    documentSessionRef.current = session
    saveInFlightRef.current = null
    activeProjectIdRef.current = queryProjectId
    setActiveProjectId(queryProjectId)
    setIsProjectLoading(true)
    setSavePhase('idle')
    setSaveMessage('')

    const isCurrent = () => documentSessionRef.current === session
    const load = async () => {
      try {
        if (!identity) return
        if (!queryProjectId) {
          resetScene()
          setProjectName('Untitled Project')
        } else {
          const project = isGuestMode
            ? readGuestProjects().find((entry) => entry.id === queryProjectId)
            : await fetchProjectSnapshot({ uid: authUser.uid, projectId: queryProjectId })
          if (!isCurrent()) return
          if (!project) throw new Error('This project could not be found. Choose another project or check your account.')
          if (!applyProjectSnapshot({
            ...(project.snapshot ?? {}),
            floorPlan: project.snapshot?.floorPlan ?? project.floorPlan,
          })) throw new Error('This project could not be read. Your saved copy has not been changed.')
          setProjectName(project.name || deriveProjectName(createProjectSnapshot(useSceneStore.getState())))
        }
        clearHistory()
        setCameraMode('top')
        setUiMode('draw')
        session.ready = true
        setIsProjectLoading(false)
      } catch (error) {
        if (isCurrent()) navigate('/dashboard', { replace: true, state: { error: error.message } })
      }
    }
    void load()
  }, [authUser, clearHistory, isGuestMode, navigate, queryProjectId, resetScene, setCameraMode, setUiMode])

  useEffect(() => () => {
    documentSessionRef.current = null
    window.clearTimeout(statusClearTimeoutRef.current)
  }, [])

  const setTransientStatus = useCallback((nextState, message, duration = 3000) => {
    setSaveState(nextState)
    setSaveMessage(message)

    if (statusClearTimeoutRef.current) {
      window.clearTimeout(statusClearTimeoutRef.current)
    }

    if (duration > 0) {
      statusClearTimeoutRef.current = window.setTimeout(() => {
        setSaveState('idle')
        setSaveMessage('')
        statusClearTimeoutRef.current = null
      }, duration)
    }
  }, [])

  const ensureSelectedRoom = () => {
    if (floorPlan.selectedRoomId) return true
    if (floorPlan.rooms[0]?.id) {
      selectRoom(floorPlan.rooms[0].id)
      return true
    }
    return false
  }

  const openVisualizeMode = () => {
    if (!ensureSelectedRoom()) {
      setTransientStatus('error', 'Create or select a room before entering 3D.', 3200)
      return
    }

    setCameraMode('orbit')
    setUiMode('visualize')
  }

  const toggle3DMode = () => {
    if (is3DMode) {
      setUiMode('draw')
      setCameraMode('top')
    } else {
      openVisualizeMode()
    }
  }

  useEffect(() => {
    setActiveProjectId(queryProjectId)
  }, [queryProjectId])

  useEffect(() => {
    if (!auth) return undefined

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user)
    })

    return () => unsubscribe()
  }, [])

  useEffect(() => {
    if (!activeProjectId && derivedProjectName && derivedProjectName !== projectName) {
      setProjectName(derivedProjectName)
    }
  }, [activeProjectId, derivedProjectName, projectName])

  const handleToggleSidebar = () => {
    setIsSidebarOpen((prev) => !prev)
  }

  const performSave = useCallback(async ({ auto = false } = {}) => {
    const session = documentSessionRef.current
    if (!session?.ready || (auto && !activeProjectIdRef.current)) return false
    if (saveInFlightRef.current) return saveInFlightRef.current
    const isCurrent = () => documentSessionRef.current === session &&
      (auth?.currentUser?.uid ?? (isGuestModeRef.current ? 'guest' : null)) === session.identity
    const wasNew = !activeProjectIdRef.current

    const save = async () => {
      await Promise.resolve()
      setSavePhase('saving')
      if (!auto) setTransientStatus('saving', 'Saving project…', 0)
      try {
        do {
          if (!isCurrent()) return false
          const state = useSceneStore.getState()
          const revision = state.documentRevision
          const snapshot = createProjectSnapshot(state)
          const name = projectNameRef.current?.trim() || deriveProjectName(snapshot)
          let projectId = activeProjectIdRef.current
          if (session.identity === 'guest') {
            const now = new Date().toISOString()
            projectId ??= `room_${crypto.randomUUID()}`
            const existing = readGuestProjects().find((project) => project.id === projectId)
            upsertGuestProject({
              ...existing,
              id: projectId,
              name,
              snapshot,
              floorPlan: snapshot.floorPlan,
              roomCount: snapshot.floorPlan.rooms.length,
              createdAt: existing?.createdAt ?? now,
              updatedAt: now,
            })
          } else {
            projectId = await saveProjectSnapshot({ uid: session.identity, projectId, name, snapshot })
          }
          if (!isCurrent()) return false
          activeProjectIdRef.current = projectId
          session.projectId = projectId
          setActiveProjectId(projectId)
          useSceneStore.getState().markSaved(revision)
        } while (useSceneStore.getState().documentRevision > useSceneStore.getState().lastSavedRevision)
        setSavePhase('idle')
        if (!auto) setTransientStatus('success', 'Project saved!', 2000)
        if (wasNew) navigate(`/app/${encodeURIComponent(activeProjectIdRef.current)}`, { replace: true })
        return true
      } catch (error) {
        if (isCurrent()) {
          setSavePhase('error')
          setTransientStatus('error', error.message || 'Saving failed. Your edits remain open; try saving again.', 0)
        }
        return false
      } finally {
        if (documentSessionRef.current === session) saveInFlightRef.current = null
      }
    }
    saveInFlightRef.current = save()
    return saveInFlightRef.current
  }, [navigate, setTransientStatus])

  useEffect(() => {
    performSaveRef.current = performSave
  }, [performSave])

  useEffect(() => {
    if (!activeProjectId || isProjectLoading) {
      return undefined
    }

    let timer = null
    const schedule = () => {
      const current = useSceneStore.getState()
      if (current.documentRevision <= current.lastSavedRevision) {
        return
      }

      if (timer) {
        window.clearTimeout(timer)
      }
      timer = window.setTimeout(() => {
        timer = null
        void performSaveRef.current?.({ auto: true })
      }, 1500)
    }

    schedule()
    const unsubscribe = useSceneStore.subscribe((state, previousState) => {
      if (state.documentRevision !== previousState.documentRevision) {
        schedule()
      }
    })

    return () => {
      if (timer) {
        window.clearTimeout(timer)
      }
      unsubscribe()
    }
  }, [activeProjectId, isProjectLoading])

  useEffect(() => {
    if (!isDirty) {
      return undefined
    }

    const handleBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty])

  const openHelp = useCallback((tab = 'basics') => {
    if (document.pointerLockElement) {
      document.exitPointerLock?.()
    }
    // Keyboard shortcuts open help without a click; move focus to the trigger so
    // closing the dialog returns it to a sensible place.
    helpButtonRef.current?.focus()
    setHelpTab(tab === 'shortcuts' ? 'shortcuts' : 'basics')
  }, [])

  const dismissOnboarding = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'done')
    }
    setShowOnboarding(false)
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.defaultPrevented) {
        return
      }

      if (isProjectLoading || document.querySelector('[role="dialog"], dialog[open]')) {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') event.preventDefault()
        return
      }

      const target = event.target
      const tagName = target?.tagName?.toLowerCase()
      const isEditable =
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        Boolean(target?.isContentEditable)
      const modifier = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()

      if (modifier && key === 's') {
        event.preventDefault()
        if (!event.repeat) {
          void performSaveRef.current?.({ auto: false })
        }
        return
      }

      if (modifier && key === 'z') {
        if (isEditable) {
          return
        }
        event.preventDefault()
        if (event.shiftKey) {
          redo()
        } else {
          undo()
        }
        return
      }

      if (modifier && key === 'y') {
        if (isEditable) {
          return
        }
        event.preventDefault()
        redo()
        return
      }

      if (!modifier && !event.altKey && event.key === '?' && !isEditable) {
        event.preventDefault()
        openHelp('shortcuts')
        return
      }

      if (event.key === 'Escape' && helpTab) {
        event.preventDefault()
        setHelpTab(null)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [helpTab, isProjectLoading, openHelp, redo, undo])

  const blocker = useBlocker(() => {
    const state = useSceneStore.getState()
    return Boolean(documentSessionRef.current?.ready) && state.documentRevision > state.lastSavedRevision
  })

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    let cancelled = false
    void performSave({ auto: false }).then((saved) => {
      if (cancelled) return
      if (saved) blocker.proceed()
      else blocker.reset()
    })
    return () => { cancelled = true }
  }, [blocker, performSave])

  const handleSave = () => {
    void performSave({ auto: false })
  }

  const handleBackToDashboard = useCallback(async () => {
    const state = useSceneStore.getState()
    if (state.documentRevision > state.lastSavedRevision && !isProjectLoading) {
      const saved = await performSave({ auto: false })
      if (!saved) {
        return
      }
    }
    navigate('/dashboard')
  }, [isProjectLoading, navigate, performSave])

  const saveStatus =
    savePhase === 'saving'
      ? { label: 'Saving…', tone: 'saving' }
      : savePhase === 'error'
        ? { label: 'Save failed', tone: 'error' }
        : isDirty || !activeProjectId
          ? { label: 'Unsaved changes', tone: 'dirty' }
          : { label: 'Saved', tone: 'saved' }

  return (
    <div className="editor-shell">
      <div className="editor-narrow-notice" role="alert">
        <h1>Roometry needs a wider window.</h1>
        <p>
          This studio is built for desktop screens. Widen the window to at least
          1024 px to use the editor.
        </p>
        <button type="button" className="editor-narrow-back" onClick={handleBackToDashboard}>
          Back to dashboard
        </button>
      </div>

      {/* Header */}
      <EditorHeader
        projectName={projectName}
        onBack={handleBackToDashboard}
        backDisabled={savePhase === 'saving'}
        loading={isProjectLoading}
        onSave={handleSave}
        onUndo={undo}
        onRedo={redo}
        canUndo={!isProjectLoading && canUndo}
        canRedo={!isProjectLoading && canRedo}
        saveStatus={saveStatus}
        onHelp={openHelp}
        helpButtonRef={helpButtonRef}
        is3DMode={is3DMode}
        onToggleMode={toggle3DMode}
        onToggleSidebar={handleToggleSidebar}
        isSidebarOpen={isSidebarOpen}
      />

      {storageError && <p className="editor-storage-warning" role="alert">{storageError}</p>}
      <HelpModal
        open={helpTab !== null}
        tab={helpTab ?? 'basics'}
        onTabChange={setHelpTab}
        onClose={() => setHelpTab(null)}
      />

      {/* Floating status toast — rendered inside editor-shell so position:absolute works */}
      <StatusBar
        message={saveMessage}
        type={saveState}
        onClose={() => setTransientStatus('idle', '')}
      />

      <div className="editor-main" id="main-content" tabIndex={-1}>
        {/* Left sidebar */}
        <SidePanel
          isOpen={isSidebarOpen}
          onToggle={handleToggleSidebar}
          title="Scene Controls"
        >
          {!isProjectLoading && showOnboarding && (
            <EditorOnboarding
              onDismiss={dismissOnboarding}
              onShowHelp={() => openHelp('basics')}
            />
          )}
          {!isProjectLoading && <SceneControls />}
        </SidePanel>

        {/* Canvas — now fills the full remaining width */}
        <motion.div
          className="editor-canvas-area"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <CanvasContainer is3DMode={is3DMode} isLoading={isProjectLoading}>
            <CanvasErrorBoundary
              key={`${activeProjectId ?? 'new'}-${is3DMode ? '3d' : '2d'}`}
              title={is3DMode ? 'The 3D view could not be rendered.' : 'The 2D planner could not be rendered.'}
            >
              {is3DMode ? (
                <Canvas3D
                  cameraMode={cameraMode}
                  preset={activePreset}
                />
              ) : (
                <Canvas2D projectName={projectName} />
              )}
            </CanvasErrorBoundary>
          </CanvasContainer>
        </motion.div>
      </div>
    </div>
  )
}

export default Editor
