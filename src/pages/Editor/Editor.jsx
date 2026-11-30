import { useCallback, useEffect, useMemo, useRef, useState, Suspense, lazy } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion, useAnimation } from 'framer-motion'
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
  normalizeRoom,
  useActiveRoom,
  useSceneStore,
} from '@store/useSceneStore'
import { SceneControls } from '@components/layout/Sidebar'
import CanvasErrorBoundary from '@components/canvas/CanvasErrorBoundary'
import ShortcutHelpModal from '@components/ShortcutHelpModal'
import ThemeToggle from '@components/ThemeToggle'
import { auth } from '@appFirebase/firebase'
import { fetchProjectSnapshot, saveProjectSnapshot } from '@appFirebase/projects'
import '../../styles/editor-ui.css'
import './Editor.css'

// The 2D planner and the three.js scene are by far the heaviest parts of the
// app; load them only when the editor actually mounts a canvas.
const Canvas2D = lazy(() => import('@components/canvas/Canvas2D'))
const Canvas3D = lazy(() => import('@components/canvas/Canvas3D'))

const GUEST_MODE_STORAGE_KEY = 'roometry_guest_mode'
const GUEST_PROJECTS_STORAGE_KEY = 'roometry_guest_rooms'
const WALL_KEYS = ['north', 'south', 'east', 'west']

const cloneSerializable = (value) => JSON.parse(JSON.stringify(value))

const createSnapshotFromState = (state) =>
  cloneSerializable({
    walls: state.walls,
    floor: state.floor,
    ceiling: state.ceiling,
    furniture: state.furniture,
    cameraMode: state.cameraMode,
    firstPerson: state.firstPerson,
    floorPlan: {
      ...state.floorPlan,
      constraintMessage: null,
    },
  })

const deriveProjectName = (snapshot) => {
  const selected = snapshot.floorPlan.rooms.find((room) => room.id === snapshot.floorPlan.selectedRoomId)
  if (selected?.name) return selected.name
  if (snapshot.floorPlan.rooms[0]?.name) return snapshot.floorPlan.rooms[0].name
  return `Project ${new Date().toLocaleDateString()}`
}

const clampCoord = (value, min, max) => (max < min ? min : Math.min(Math.max(value, min), max))

const clampRoomToCanvas = (room, canvas) => ({
  ...room,
  x: clampCoord(room.x, -canvas.width / 2, canvas.width / 2 - room.width),
  z: clampCoord(room.z, -canvas.depth / 2, canvas.depth / 2 - room.depth),
})

const applySnapshotToStore = (snapshot) => {
  if (!snapshot || typeof snapshot !== 'object') return false

  const current = useSceneStore.getState()
  const incomingFloorPlan = { ...(snapshot.floorPlan ?? {}) }
  delete incomingFloorPlan.livePreview
  const incomingCanvas = {
    ...current.floorPlan.canvas,
    ...(incomingFloorPlan.canvas ?? {}),
  }
  const incomingRooms = Array.isArray(incomingFloorPlan.rooms)
    ? cloneSerializable(incomingFloorPlan.rooms)
        .map(normalizeRoom)
        .map((room) => clampRoomToCanvas(room, incomingCanvas))
    : current.floorPlan.rooms
  const selectedRoomId =
    incomingRooms.find((room) => room.id === incomingFloorPlan.selectedRoomId)?.id ??
    incomingRooms[0]?.id ??
    null

  const nextWalls = { ...current.walls }
  for (const wallKey of WALL_KEYS) {
    nextWalls[wallKey] = {
      ...current.walls[wallKey],
      ...(snapshot.walls?.[wallKey] ?? {}),
    }
  }

  useSceneStore.setState(
    {
      walls: nextWalls,
      floor: {
        ...current.floor,
        ...(snapshot.floor ?? {}),
      },
      ceiling: {
        ...current.ceiling,
        ...(snapshot.ceiling ?? {}),
      },
      furniture: Array.isArray(snapshot.furniture)
        ? cloneSerializable(snapshot.furniture)
        : current.furniture,
      cameraMode: snapshot.cameraMode ?? current.cameraMode,
      firstPerson: {
        ...current.firstPerson,
        ...(snapshot.firstPerson ?? {}),
      },
      floorPlan: {
        ...current.floorPlan,
        ...incomingFloorPlan,
        canvas: incomingCanvas,
        rooms: incomingRooms,
        selectedRoomId,
        constraintMessage: null,
      },
    },
    false,
  )

  return true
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
        >
          <span style={{ color: colors[type] }}>{message}</span>
          <button className="editor-status-bar-close" onClick={onClose}>
            <X size={14} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// ── Animated side panel ───────────────────────────────────────────────────
const SidePanel = ({ children, isOpen, onToggle, title }) => {
  const panelControls = useAnimation()

  useEffect(() => {
    if (isOpen) {
      panelControls.start({ x: 0, opacity: 1 })
    } else {
      panelControls.start({ x: 20, opacity: 0.5 })
    }
  }, [isOpen, panelControls])

  return (
    <motion.div
      className={`editor-side-panel ${isOpen ? 'open' : 'closed'}`}
      animate={panelControls}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="editor-side-panel-header">
        <motion.h3
          initial={false}
          animate={{ opacity: isOpen ? 1 : 0 }}
          transition={{ duration: 0.2 }}
        >
          {title}
        </motion.h3>
        {/* Rotate: 0 = pointing left (collapse), 180 = pointing right (expand) */}
        <motion.button
          className="editor-side-panel-toggle"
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
        initial={false}
        animate={{ opacity: isOpen ? 1 : 0, y: isOpen ? 0 : 10 }}
        transition={{ duration: 0.2, delay: isOpen ? 0.1 : 0 }}
      >
        {children}
      </motion.div>
    </motion.div>
  )
}

// ── Header ────────────────────────────────────────────────────────────────
const EditorHeader = ({
  projectName,
  onBack,
  backDisabled,
  onSave,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  saveStatus,
  onHelp,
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
          >
            {is3DMode ? <LayoutGrid size={18} /> : <Eye size={18} />}
            <span>{is3DMode ? '2D' : '3D'}</span>
          </motion.button>
          <motion.button
            className="editor-help-btn"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onHelp}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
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
  const [isProjectLoading, setIsProjectLoading] = useState(false)
  const [saveState, setSaveState] = useState('idle')
  const [savePhase, setSavePhase] = useState('idle')
  const [saveMessage, setSaveMessage] = useState('')
  const [helpOpen, setHelpOpen] = useState(false)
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
  const saveInFlightRef = useRef(false)
  const saveQueuedRef = useRef(false)
  const queuedManualRef = useRef(false)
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
    if (!queryProjectId) {
      resetScene()
      clearHistory()
      setCameraMode('top')
      setUiMode('draw')
      setProjectName('Untitled Project')
    }
  }, [clearHistory, queryProjectId, resetScene, setCameraMode, setUiMode])

  useEffect(() => {
    if (!queryProjectId) {
      return
    }

    let cancelled = false
    setIsProjectLoading(true)

    const loadDirectProject = async () => {
      try {
        let project = null

        if (guestModePreference) {
          const stored = JSON.parse(
            window.localStorage.getItem(GUEST_PROJECTS_STORAGE_KEY) ?? '[]',
          )
          project = Array.isArray(stored)
            ? stored.find((entry) => entry.id === queryProjectId)
            : null
        } else if (authUser) {
          project = await fetchProjectSnapshot({
            uid: authUser.uid,
            projectId: queryProjectId,
          })
        } else {
          return
        }

        if (cancelled) {
          return
        }

        if (!project) {
          navigate('/dashboard', { replace: true })
          return
        }

        applySnapshotToStore({
          ...(project.snapshot ?? {}),
          floorPlan: project.snapshot?.floorPlan ?? project.floorPlan,
        })
        clearHistory()
        setCameraMode('top')
        setUiMode('draw')
        setProjectName(project.name ?? deriveProjectName(project.snapshot ?? {}))
      } catch (error) {
        console.error('Error loading project:', error)
        navigate('/dashboard', { replace: true })
      } finally {
        if (!cancelled) {
          setIsProjectLoading(false)
        }
      }
    }

    loadDirectProject()

    return () => {
      cancelled = true
    }
  }, [
    authUser,
    clearHistory,
    guestModePreference,
    navigate,
    queryProjectId,
    setCameraMode,
    setUiMode,
  ])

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
    if (auto && !activeProjectIdRef.current) {
      return false
    }

    if (saveInFlightRef.current) {
      saveQueuedRef.current = true
      queuedManualRef.current = queuedManualRef.current || !auto
      return false
    }

    const revisionAtStart = useSceneStore.getState().documentRevision
    const snapshot = createSnapshotFromState(useSceneStore.getState())
    const saveName = projectNameRef.current?.trim() || deriveProjectName(snapshot)

    saveInFlightRef.current = true
    setSavePhase('saving')
    if (!auto) {
      setTransientStatus('saving', 'Saving project…', 0)
    }

    try {
      if (isGuestModeRef.current) {
        const stored = JSON.parse(window.localStorage.getItem(GUEST_PROJECTS_STORAGE_KEY) ?? '[]')
        const projects = Array.isArray(stored) ? stored : []
        const now = new Date().toISOString()
        const projectId = activeProjectIdRef.current ?? `room_${Date.now()}`
        const existing = projects.find((project) => project.id === projectId)
        const nextProject = {
          ...(existing ?? { createdAt: now }),
          id: projectId,
          name: saveName,
          snapshot,
          floorPlan: snapshot.floorPlan,
          roomCount: snapshot.floorPlan?.rooms?.length ?? 0,
          updatedAt: now,
        }
        const nextProjects = existing
          ? projects.map((project) => (project.id === projectId ? nextProject : project))
          : [nextProject, ...projects]

        window.localStorage.setItem(GUEST_PROJECTS_STORAGE_KEY, JSON.stringify(nextProjects))
        if (!activeProjectIdRef.current) {
          activeProjectIdRef.current = projectId
          setActiveProjectId(projectId)
        }
      } else if (authUserRef.current) {
        const currentProjectId = activeProjectIdRef.current
        const savedProjectId = await saveProjectSnapshot({
          uid: authUserRef.current.uid,
          projectId: currentProjectId,
          name: saveName,
          snapshot,
        })

        if (!currentProjectId && savedProjectId) {
          activeProjectIdRef.current = savedProjectId
          setActiveProjectId(savedProjectId)
          navigate(`/app/${encodeURIComponent(savedProjectId)}`, {
            replace: true,
            state: { snapshot, floorPlan: snapshot.floorPlan },
          })
        }
      } else {
        throw new Error('Sign in or continue as a guest before saving.')
      }

      useSceneStore.getState().markSaved(revisionAtStart)
      setSavePhase('idle')
      if (!auto) {
        setTransientStatus('success', 'Project saved!', 2000)
      }
      return true
    } catch (error) {
      console.error('Error saving project:', error)
      setSavePhase('error')
      setTransientStatus('error', error.message || 'Failed to save project', 3000)
      return false
    } finally {
      saveInFlightRef.current = false
      if (saveQueuedRef.current) {
        saveQueuedRef.current = false
        const manual = queuedManualRef.current
        queuedManualRef.current = false
        const current = useSceneStore.getState()
        if (manual || current.documentRevision > current.lastSavedRevision) {
          window.setTimeout(() => {
            void performSaveRef.current?.({ auto: !manual })
          }, 0)
        }
      }
    }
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

  const openHelp = useCallback(() => {
    if (document.pointerLockElement) {
      document.exitPointerLock?.()
    }
    setHelpOpen(true)
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.defaultPrevented) {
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
        openHelp()
        return
      }

      if (event.key === 'Escape' && helpOpen) {
        event.preventDefault()
        setHelpOpen(false)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [helpOpen, openHelp, redo, undo])

  const handleSave = () => {
    void performSave({ auto: false })
  }

  const handleBackToDashboard = useCallback(async () => {
    if (isDirty) {
      const saved = await performSave({ auto: false })
      if (!saved) {
        return
      }
    }
    navigate('/dashboard')
  }, [isDirty, navigate, performSave])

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
        <h2>Roometry needs a wider window.</h2>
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
        onSave={handleSave}
        onUndo={undo}
        onRedo={redo}
        canUndo={canUndo}
        canRedo={canRedo}
        saveStatus={saveStatus}
        onHelp={openHelp}
        is3DMode={is3DMode}
        onToggleMode={toggle3DMode}
        onToggleSidebar={handleToggleSidebar}
        isSidebarOpen={isSidebarOpen}
      />

      <ShortcutHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* Floating status toast — rendered inside editor-shell so position:absolute works */}
      <StatusBar
        message={saveMessage}
        type={saveState}
        onClose={() => setTransientStatus('idle', '')}
      />

      <div className="editor-main">
        {/* Left sidebar */}
        <SidePanel
          isOpen={isSidebarOpen}
          onToggle={handleToggleSidebar}
          title="Scene Controls"
        >
          <SceneControls />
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
