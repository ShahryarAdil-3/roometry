import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Brand from '@components/Brand'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
} from 'firebase/firestore'
import {
  Clock,
  Cuboid,
  LayoutGrid,
  LogOut,
  Pencil,
  Plus,
  Trash2,
  MoreVertical,
  FileImage,
} from 'lucide-react'
import { auth, db } from '@appFirebase/firebase'
import { saveProjectSnapshot } from '@appFirebase/projects'
import { decodeProjectSnapshot } from '@utils/projectSnapshot'
import { deleteGuestProject, readGuestProjects, renameGuestProject, upsertGuestProject } from '@utils/projectStorage'
import ThemeToggle from '@components/ThemeToggle'
import useDialogFocus from '@/hooks/useDialogFocus'
import FloorPlanImportModal from '@components/FloorPlanImportModal'
import ProjectPlanThumbnail from '@components/ProjectPlanThumbnail'
import { DEFAULT_ROOM_TYPE, isRoomType } from '@/config/roomTypes'
import './Dashboard.css'

const getCreatedTime = (room) => {
  const value = room?.createdAt ?? room?.updatedAt
  if (!value) return 0
  if (typeof value.toDate === 'function') return value.toDate().getTime()
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'number') return value
  const parsed = new Date(value).getTime()
  return Number.isNaN(parsed) ? 0 : parsed
}

const sortRoomsNewestFirst = (rooms) => (
  Array.isArray(rooms) ? [...rooms].sort((a, b) => getCreatedTime(b) - getCreatedTime(a)) : []
)

const formatDateRelative = (value) => {
  if (!value) return 'Just now'
  const date = typeof value.toDate === 'function' ? value.toDate() : new Date(value)
  const now = new Date()
  const diff = now - date

  const seconds = Math.floor(diff / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (days > 7) return date.toLocaleDateString()
  if (days > 0) return `${days} day${days > 1 ? 's' : ''} ago`
  if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''} ago`
  if (minutes > 0) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`
  return 'Just now'
}

// Animated Project Card
const ProjectCard = ({
  room,
  index,
  onEdit,
  onDelete,
  onOpen
}) => {
  const reduceMotion = useReducedMotion()
  const [showActions, setShowActions] = useState(false)
  const planRooms = room.floorPlan?.rooms ?? []
  const primaryRoom =
    planRooms.find((entry) => entry.id === room.snapshot?.floorPlan?.selectedRoomId) ?? planRooms[0]
  const dimensions = primaryRoom
    ? { width: primaryRoom.width, depth: primaryRoom.depth }
    : room.snapshot?.dimensions ?? null
  const furnitureCount = Array.isArray(room.snapshot?.furniture)
    ? room.snapshot.furniture.length
    : room.snapshot?.furnitureCount || 0

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, duration: 0.5 }}
      exit={reduceMotion ? undefined : { opacity: 0, y: -20, scale: 0.95 }}
      className="project-card"
    >
      <div className="project-card-image">
        {planRooms.length > 0 ? (
          <ProjectPlanThumbnail rooms={planRooms} />
        ) : (
          <div className="project-card-image-placeholder">
            {room.name?.charAt(0)?.toUpperCase() || 'P'}
          </div>
        )}
        <div className="project-card-badge">
          {room.snapshot?.cameraMode === 'firstPerson' ? '3D' : '2D'}
        </div>
        {room.importedFromImage && (
          <div className="project-card-badge-import">Imported</div>
        )}
      </div>

      <div className="project-card-content">
        <div className="project-card-header">
          <h3 className="project-card-title">
            <button
              type="button"
              className="project-card-open"
              aria-label={`Open ${room.name || `project ${index + 1}`}`}
              onClick={() => onOpen(room)}
            >
              {room.name || `Project ${index + 1}`}
            </button>
          </h3>
          {showActions && (
            <div className="project-card-actions" id={`project-actions-${room.id}`}>
              <button
                type="button"
                className="project-card-action-btn"
                aria-label={`Rename ${room.name || `project ${index + 1}`}`}
                onClick={() => onEdit(room)}
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                className="project-card-action-btn project-card-action-btn-danger"
                aria-label={`Delete ${room.name || `project ${index + 1}`}`}
                onClick={() => onDelete(room)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          )}
          <button
            type="button"
            className="project-card-more-btn"
            aria-label={`Actions for ${room.name || `project ${index + 1}`}`}
            aria-expanded={showActions}
            aria-controls={showActions ? `project-actions-${room.id}` : undefined}
            onClick={() => setShowActions(!showActions)}
          >
            <MoreVertical size={16} />
          </button>
        </div>

        <div className="project-card-meta">
          <span className="project-card-date">
            <Clock size={12} />
            Created {formatDateRelative(room.createdAt)}
          </span>
          {dimensions && (
            <span className="project-card-dimensions">
              Room size · {Number(dimensions.width).toFixed(1)} m × {Number(dimensions.depth).toFixed(1)} m
            </span>
          )}
        </div>

        <div className="project-card-stats">
          <span className="project-card-stat">
            <Cuboid size={14} />
            {furnitureCount} {furnitureCount === 1 ? 'item' : 'items'}
          </span>
          <span className="project-card-stat">
            <LayoutGrid size={14} />
            {planRooms.length || 1} {planRooms.length === 1 || !planRooms.length ? 'room' : 'rooms'}
          </span>
        </div>
      </div>
    </motion.div>
  )
}

// Empty State
const EmptyState = ({ onCreate }) => {
  const reduceMotion = useReducedMotion()
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5 }}
      className="empty-state"
    >
      <motion.div
        className="empty-state-icon"
        initial={reduceMotion ? false : { rotate: -20, opacity: 0 }}
        animate={{ rotate: 0, opacity: 1 }}
        transition={{ delay: 0.2, duration: 0.5, type: 'spring', stiffness: 200 }}
      >
        <LayoutGrid size={48} />
      </motion.div>
      <h3 className="empty-state-title">Your first room starts here.</h3>
      <p className="empty-state-description">
        Create a room with your own dimensions, then explore layouts and furniture in 2D and 3D. Your projects will appear here.
      </p>
      <motion.button
        className="empty-state-button"
        initial={reduceMotion ? false : { y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.4, duration: 0.5 }}
        onClick={onCreate}
      >
        <Plus size={18} />
        Create New Project
      </motion.button>    </motion.div>
  )
}

// Create Project Modal
const CreateProjectModal = ({ isOpen, onClose, onCreate, error }) => {
  const reduceMotion = useReducedMotion()
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [width, setWidth] = useState(18)
  const [depth, setDepth] = useState(14)
  const [pixelsPerMeter, setPixelsPerMeter] = useState(36)
  const [template, setTemplate] = useState('blank')

  const resetForm = () => {
    setName('')
    setWidth(18)
    setDepth(14)
    setPixelsPerMeter(36)
    setTemplate('blank')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      if (await onCreate({ name, width, depth, pixelsPerMeter, template })) {
        resetForm()
        onClose()
      }
    } finally {
      setBusy(false)
    }
  }

  const handleClose = () => {
    if (busy) return
    resetForm()
    onClose()
  }
  const dialogRef = useDialogFocus(isOpen, handleClose)

  if (!isOpen) return null

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0 }}
          className="modal-overlay"
          onClick={handleClose}
        >
          <motion.div
            initial={reduceMotion ? false : { y: 50, opacity: 0, scale: 0.95 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={reduceMotion ? undefined : { y: 50, opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.3 }}
            className="modal-content"
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-project-title"
            aria-describedby="create-project-guidance"
            aria-busy={busy}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 id="create-project-title" className="modal-title">Create New Project</h2>
                <p id="create-project-guidance" className="modal-hint">Start with one room. Add more rooms and furniture in the editor.</p>
              </div>
              <button className="modal-close" onClick={handleClose} aria-label="Close create project" disabled={busy}>
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmit} className="modal-form">
              <div className="modal-field">
                <label className="modal-label" htmlFor="project-name">Project Name</label>
                <input
                  type="text"
                  id="project-name"
                  disabled={busy}
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="My Living Room"
                  className="modal-input"
                />
                <p className="modal-hint">A friendly name, like “Living room” or “Studio flat”.</p>
              </div>

              <div className="modal-field">
                <label className="modal-label" htmlFor="project-room-type">Room type</label>
                <select
                  id="project-room-type"
                  disabled={busy}
                  value={template}
                  onChange={(e) => setTemplate(e.target.value)}
                  className="modal-select"
                >
                  <option value="blank">Other / unassigned</option>
                  <option value="living-room">Living Room</option>
                  <option value="bedroom">Bedroom</option>
                  <option value="kitchen">Kitchen</option>
                  <option value="office">Office</option>
                </select>
              </div>

              <div className="modal-fields-grid">
                <div className="modal-field">
                  <label className="modal-label" htmlFor="project-width">Width (m)</label>
                  <input
                    id="project-width"
                    disabled={busy}
                    required
                    type="number"
                    value={width}
                    onChange={(e) => setWidth(parseFloat(e.target.value) || 0)}
                    min="1"
                    max="100"
                    step="0.1"
                    className="modal-input"
                  />
                </div>
                <div className="modal-field">
                  <label className="modal-label" htmlFor="project-depth">Depth (m)</label>
                  <input
                    id="project-depth"
                    disabled={busy}
                    required
                    type="number"
                    value={depth}
                    onChange={(e) => setDepth(parseFloat(e.target.value) || 0)}
                    min="1"
                    max="100"
                    step="0.1"
                    className="modal-input"
                  />
                </div>
              </div>
              <p className="modal-hint">Room size in metres. You can change these later.</p>

              <div className="modal-field">
                <label className="modal-label" htmlFor="project-grid">Grid size on screen</label>
                <input
                  id="project-grid"
                  disabled={busy}
                  type="range"
                  value={pixelsPerMeter}
                  onChange={(e) => setPixelsPerMeter(parseInt(e.target.value))}
                  min="16"
                  max="140"
                  step="2"
                  className="modal-range"
                />
                <span className="modal-range-value">{pixelsPerMeter} px/m</span>
                <p className="modal-hint">
                  Larger dots are easy to see; this only changes the editor view, not room sizes.
                </p>
              </div>

              {error && <p className="dashboard-error" role="alert">{error}</p>}
              <div className="modal-actions">
                <button type="button" className="modal-button-secondary" onClick={handleClose} disabled={busy}>
                  Cancel
                </button>
                <button type="submit" className="modal-button-primary" disabled={busy}>
                  <Plus size={16} />
                  {busy ? 'Creating…' : 'Create Project'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Confirm Delete Modal
const ConfirmDeleteModal = ({ isOpen, onClose, onConfirm, itemName, error }) => {
  const reduceMotion = useReducedMotion()
  const [busy, setBusy] = useState(false)
  const handleClose = () => {
    if (!busy) onClose()
  }
  const dialogRef = useDialogFocus(isOpen, handleClose)
  const handleConfirm = async () => {
    if (busy) return
    setBusy(true)
    try {
      await onConfirm()
    } finally {
      setBusy(false)
    }
  }
  if (!isOpen) return null

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0 }}
          className="modal-overlay"
          onClick={handleClose}
        >
          <motion.div
            initial={reduceMotion ? false : { y: 50, opacity: 0, scale: 0.95 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={reduceMotion ? undefined : { y: 50, opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.3 }}
            className="modal-content modal-content-sm"
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-project-title"
            aria-busy={busy}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 id="delete-project-title" className="modal-title">Confirm Delete</h2>
              <button className="modal-close" onClick={handleClose} disabled={busy} aria-label="Close delete project">
                &times;
              </button>
            </div>

            <div className="modal-body">
              <p>Are you sure you want to delete "{itemName}"? This action cannot be undone.</p>
            </div>

            {error && <p className="dashboard-error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="button" className="modal-button-secondary" onClick={handleClose} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="modal-button-danger" onClick={handleConfirm} disabled={busy}>
                <Trash2 size={16} />
                {busy ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Edit Project Modal
const EditProjectModal = ({ isOpen, onClose, onSave, project, error }) => {
  const reduceMotion = useReducedMotion()
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState(project?.name || '')
  const [lastOpen, setLastOpen] = useState(isOpen)

  // Re-seed the field each time the modal opens so it never shows a stale draft
  // or an empty name captured before the project was selected.
  if (isOpen !== lastOpen) {
    setLastOpen(isOpen)
    if (isOpen) {
      setName(project?.name || '')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const nextName = name.trim()
    if (!nextName || busy) return
    setBusy(true)
    try {
      if (await onSave({ ...project, name: nextName })) onClose()
    } finally {
      setBusy(false)
    }
  }
  const handleClose = () => {
    if (!busy) onClose()
  }
  const dialogRef = useDialogFocus(isOpen, handleClose)

  if (!isOpen) return null

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0 }}
          className="modal-overlay"
          onClick={handleClose}
        >
          <motion.div
            initial={reduceMotion ? false : { y: 50, opacity: 0, scale: 0.95 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={reduceMotion ? undefined : { y: 50, opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.3 }}
            className="modal-content"
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-project-title"
            aria-busy={busy}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 id="edit-project-title" className="modal-title">Edit Project</h2>
              <button className="modal-close" onClick={handleClose} disabled={busy} aria-label="Close edit project">
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmit} className="modal-form">
              <div className="modal-field">
                <label className="modal-label" htmlFor="project-name">Project Name</label>
                <input
                  type="text"
                  id="project-name"
                  disabled={busy}
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="My Living Room"
                  className="modal-input"
                />
              </div>

              {error && <p className="dashboard-error" role="alert">{error}</p>}
              <div className="modal-actions">
                <button type="button" className="modal-button-secondary" onClick={handleClose} disabled={busy}>
                  Cancel
                </button>
                <button type="submit" className="modal-button-primary" disabled={busy || !name.trim()}>
                  <Pencil size={16} />
                  {busy ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Dashboard Header
const DashboardHeader = ({ onLogout, onCreate, isGuest }) => (
  <header className="dashboard-header">
    <div className="dashboard-header-left">
      <Link to="/" className="dashboard-logo" aria-label="Back to the Roometry home page">
        <Brand />
      </Link>
      <span className="dashboard-header-label">Workspace</span>
    </div>
    <div className="dashboard-header-right">
      <ThemeToggle />
      <button className="dashboard-button-primary" onClick={onCreate}>
        <Plus size={16} />
        New Project
      </button>
      <button className="dashboard-button-secondary" onClick={onLogout}>
        <LogOut size={16} />
        {isGuest ? 'Exit guest mode' : 'Log out'}
      </button>
    </div>
  </header>
)

// Welcome and an alternative starting point use the existing creation/import flows.
const QuickActions = ({ onAction, isGuest, profileLabel }) => (
  <section className="quick-actions" aria-labelledby="workspace-title">
    <div className="workspace-welcome">
      <p className="workspace-eyebrow">A little space for your next idea</p>
      <h1 id="workspace-title" className="dashboard-welcome">
        {isGuest ? 'Guest workspace' : 'Your design workspace'}
      </h1>
      <p className="workspace-intro">
        {isGuest ? 'Make room for a new perspective.' : `Welcome back${profileLabel ? `, ${profileLabel}` : ''}.`}
        {' '}Start with a room, or pick up a project below.
      </p>
      <div className="workspace-storage-notice">
        <strong>{isGuest ? 'Saved in this browser' : 'Connected to your account'}</strong>
        <p>{isGuest
          ? 'Guest projects are saved only in this browser. Clearing browser data removes them; they are not backed up to the cloud.'
          : 'Your account projects are saved to the cloud. Sign in to the same account to continue on another device.'}</p>
      </div>
    </div>
    <div className="workspace-import-card">
      <FileImage size={28} aria-hidden="true" />
      <h2>Already have a floor plan?</h2>
      <p>Upload a floor plan image, set its scale, then review and adjust the detected rooms before you start designing.</p>
      <button className="quick-action" onClick={() => onAction('import')}>
        <Plus size={16} aria-hidden="true" />
        Import Floor Plan
      </button>
    </div>
  </section>
)

// Projects Grid
const ProjectsGrid = ({ rooms, onEdit, onDelete, onOpen, onCreateNew, loading }) => {
  const reduceMotion = useReducedMotion()

  if (loading) {
    return (
      <motion.div
        initial={reduceMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        className="loading-state"
      >
        {[...Array(6)].map((_, i) => (
          <motion.div
            key={i}
            className="loading-card"
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05, duration: 0.5 }}
          />
        ))}
      </motion.div>
    )
  }

  if (rooms.length === 0) {
    return <EmptyState onCreate={onCreateNew} />
  }

  return (
    <motion.div
      className="projects-grid"
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <AnimatePresence mode="popLayout">
        {rooms.map((room, i) => (
          <ProjectCard
            key={room.id}
            room={room}
            index={i}
            onEdit={() => onEdit(room)}
            onDelete={() => onDelete(room)}
            onOpen={() => onOpen(room)}
          />
        ))}
      </AnimatePresence>
    </motion.div>
  )
}

// Main Dashboard Component
function Dashboard() {
  const reduceMotion = useReducedMotion()
  const navigate = useNavigate()
  const location = useLocation()
  const accountSessionRef = useRef(null)
  const [rooms, setRooms] = useState([])
  const [loading, setLoading] = useState(true)
  const [isGuestMode, setIsGuestMode] = useState(false)
  const [profileLabel, setProfileLabel] = useState('')
  const [dashboardError, setDashboardError] = useState(location.state?.error ?? '')

  // Modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [roomToDelete, setRoomToDelete] = useState(null)
  const [roomToEdit, setRoomToEdit] = useState(null)

  const loadCloudProjects = useCallback(async (user) => {
    if (!db) throw new Error('Cloud projects are unavailable. Check the Firebase configuration or continue as a guest.')
    const roomsQuery = query(collection(db, 'rooms'), where('uid', '==', user.uid))
    const result = await getDocs(roomsQuery)
    return sortRoomsNewestFirst(result.docs.map((entry) => {
      const data = entry.data()
      const snapshot = decodeProjectSnapshot({ ...data.snapshot, floorPlan: data.snapshot?.floorPlan ?? data.floorPlan })
      return { ...data, id: entry.id, snapshot, floorPlan: snapshot.floorPlan }
    }))
  }, [])

  useEffect(() => {
    const load = async (user) => {
      const session = { uid: user?.uid ?? null }
      accountSessionRef.current = session
      setLoading(true)
      setRooms([])
      setIsCreateModalOpen(false)
      setIsDeleteModalOpen(false)
      setIsEditModalOpen(false)
      setIsImportModalOpen(false)
      try {
        if (user) {
          setIsGuestMode(false)
          setProfileLabel(user.email ?? 'Authenticated user')
          const projects = await loadCloudProjects(user)
          if (accountSessionRef.current === session) setRooms(projects)
        } else if (window.localStorage.getItem('roometry_guest_mode') === 'true') {
          setIsGuestMode(true)
          setProfileLabel('Guest mode · saved in this browser')
          setRooms(sortRoomsNewestFirst(readGuestProjects()))
        } else {
          navigate('/login', { replace: true, state: { from: '/dashboard' } })
        }
      } catch (error) {
        if (accountSessionRef.current === session) setDashboardError(error.message || 'Projects could not be loaded. Reload to try again.')
      } finally {
        if (accountSessionRef.current === session) setLoading(false)
      }
    }
    const unsubscribe = auth ? onAuthStateChanged(auth, load) : null
    if (!auth) void load(null)
    return () => {
      accountSessionRef.current = null
      unsubscribe?.()
    }
  }, [loadCloudProjects, navigate])

  const handleLogout = async () => {
    try {
      if (auth) {
        await signOut(auth)
      }
      window.localStorage.removeItem('roometry_guest_mode')
      navigate('/', { replace: true })
    } catch (error) {
      setDashboardError(error.message || 'Could not sign out. Please try again.')
    }
  }

  const handleCreateProject = async (config) => {
    setDashboardError('')
    const projectRoomId = `room_${crypto.randomUUID()}`
    const roomWidth = Math.min(100, Math.max(1, Number(config.width) || 18))
    const roomDepth = Math.min(100, Math.max(1, Number(config.depth) || 14))
    const pixelsPerMeter = Math.min(140, Math.max(16, Number(config.pixelsPerMeter) || 36))
    const margin = 2
    const projectName = (config.name || '').trim() || 'Untitled Project'
    const roomType = config.template === 'living-room' ? 'living' : config.template
    const newRoom = {
      id: projectRoomId,
      name: projectName,
      createdAt: new Date(),
      updatedAt: new Date(),
      roomCount: 1,
      snapshot: {
        walls: { north: {}, south: {}, east: {}, west: {} },
        floor: { color: '#f5f5f5' },
        ceiling: { color: '#ffffff' },
        furniture: [],
        cameraMode: 'orbit',
        dimensions: { width: roomWidth, depth: roomDepth },
        furnitureCount: 0,
        colors: { primary: '#c07a45' }
      },
      floorPlan: {
        rooms: [{
          id: projectRoomId,
          name: projectName,
          x: -roomWidth / 2,
          z: -roomDepth / 2,
          width: roomWidth,
          depth: roomDepth,
          height: 2.7,
          wallThickness: 0.15,
          doors: [],
          type: isRoomType(roomType) ? roomType : DEFAULT_ROOM_TYPE,
          color: null,
          notes: '',
        }],
        selectedRoomId: projectRoomId,
        uiMode: 'draw',
        canvas: {
          width: roomWidth + margin * 2,
          depth: roomDepth + margin * 2,
          pixelsPerMeter,
        },
        snapEnabled: true,
        snapStep: 0.5,
        constraintMessage: null
      }
    }

    const session = accountSessionRef.current
    newRoom.snapshot.floorPlan = newRoom.floorPlan
    try {
      if (isGuestMode) {
        upsertGuestProject(newRoom)
      } else {
        newRoom.id = await saveProjectSnapshot({ uid: session?.uid, name: projectName, snapshot: newRoom.snapshot })
      }
      if (accountSessionRef.current !== session) return false
      navigate(`/app/${encodeURIComponent(newRoom.id)}`)
      return true
    } catch (error) {
      if (accountSessionRef.current === session) setDashboardError(error.message || 'Could not create the project. Please try again.')
      return false
    }
  }

  const handleOpenProject = (room) => {
    navigate(`/app/${encodeURIComponent(room.id)}`, {
      state: { snapshot: room.snapshot, floorPlan: room.floorPlan },
    })
  }

  const handleDeleteProject = async (room) => {
    setRoomToDelete(room)
    setIsDeleteModalOpen(true)
  }

  const confirmDeleteProject = async () => {
    if (!roomToDelete) return

    const session = accountSessionRef.current
    setDashboardError('')
    try {
      if (isGuestMode) deleteGuestProject(roomToDelete.id)
      else await deleteDoc(doc(db, 'rooms', roomToDelete.id))
      if (accountSessionRef.current !== session) return false
      setRooms((current) => current.filter(r => r.id !== roomToDelete.id))
      setIsDeleteModalOpen(false)
      setRoomToDelete(null)
      return true
    } catch (error) {
      if (accountSessionRef.current === session) setDashboardError(error.message || 'Could not delete the project. Please try again.')
      return false
    }
  }

  const handleEditProject = (room) => {
    setRoomToEdit(room)
    setIsEditModalOpen(true)
  }

  const confirmEditProject = async (updatedRoom) => {
    const session = accountSessionRef.current
    setDashboardError('')
    try {
      if (isGuestMode) {
        renameGuestProject(updatedRoom.id, updatedRoom.name)
        setRooms(sortRoomsNewestFirst(readGuestProjects()))
      } else {
        await updateDoc(doc(db, 'rooms', updatedRoom.id), { name: updatedRoom.name, updatedAt: new Date() })
        if (accountSessionRef.current !== session) return false
        setRooms((current) => current.map(r => r.id === updatedRoom.id ? { ...r, name: updatedRoom.name } : r))
      }
      setIsEditModalOpen(false)
      setRoomToEdit(null)
      return true
    } catch (error) {
      if (accountSessionRef.current === session) setDashboardError(error.message || 'Could not rename the project. Please try again.')
      return false
    }
  }

  const handleImportProject = async ({ name, rooms, planBoundsM, canvasWidthM, pixelsPerMetre }) => {
    setDashboardError('')
    const projectRoomId = `room_${crypto.randomUUID()}`
    const projectName = (name || '').trim() || `Imported Plan ${new Date().toLocaleDateString()}`

    // Centre the plan on the bounding box of the *detected plan*, not on the
    // raw image width. The importer returns room rectangles in image
    // coordinates; subtracting the plan centre puts the plan at the origin and
    // removes the constant drift older versions had.
    const bounds = planBoundsM ?? rooms.reduce(
      (box, room) => ({
        minX: Math.min(box.minX, room.x),
        minZ: Math.min(box.minZ, room.z),
        maxX: Math.max(box.maxX, room.x + room.width),
        maxZ: Math.max(box.maxZ, room.z + room.depth),
      }),
      { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity },
    )
    const hasBounds = planBoundsM
      ? Number.isFinite(planBoundsM.width) && planBoundsM.width > 0
      : Number.isFinite(bounds.minX)
    const planWidth = hasBounds ? (planBoundsM ? planBoundsM.width : bounds.maxX - bounds.minX) : 1
    const planDepth = hasBounds ? (planBoundsM ? planBoundsM.depth : bounds.maxZ - bounds.minZ) : 1
    const centreX = hasBounds
      ? (planBoundsM ? planBoundsM.x + planBoundsM.width / 2 : bounds.minX + planWidth / 2)
      : 0
    const centreZ = hasBounds
      ? (planBoundsM ? planBoundsM.z + planBoundsM.depth / 2 : bounds.minZ + planDepth / 2)
      : 0
    const margin = 1

    const floorPlanRooms = rooms.map((room, index) => ({
      id: `${projectRoomId}_r${index}`,
      name: room.name || `Room ${index + 1}`,
      x: Math.round((room.x - centreX) * 100) / 100,
      z: Math.round((room.z - centreZ) * 100) / 100,
      width: room.width,
      depth: room.depth,
      ...(Array.isArray(room.vertices) && room.vertices.length >= 3
        ? {
            vertices: room.vertices.map(([x, z]) => [
              Math.round((x - centreX) * 100) / 100,
              Math.round((z - centreZ) * 100) / 100,
            ]),
          }
        : {}),
      height: room.height ?? 2.7,
      wallThickness: room.wallThickness ?? 0.15,
      doors: [],
      type: DEFAULT_ROOM_TYPE,
      color: null,
      notes: '',
    }))

    const canvasWidth = Math.max(Math.ceil(planWidth + margin * 2), 10)
    const canvasDepth = Math.max(Math.ceil(planDepth + margin * 2), 8)
    const ppm = Math.min(140, Math.max(16, Math.round(Number(pixelsPerMetre) || canvasWidthM || 36)))

    const newRoom = {
      id: projectRoomId,
      name: projectName,
      createdAt: new Date(),
      updatedAt: new Date(),
      roomCount: floorPlanRooms.length,
      importedFromImage: true,
      snapshot: {
        walls: { north: {}, south: {}, east: {}, west: {} },
        floor: { color: '#f5f5f5' },
        ceiling: { color: '#ffffff' },
        furniture: [],
        cameraMode: 'orbit',
        dimensions: { width: canvasWidth, depth: canvasDepth },
        furnitureCount: 0,
        colors: { primary: '#c07a45' },
      },
      floorPlan: {
        rooms: floorPlanRooms,
        selectedRoomId: floorPlanRooms[0]?.id ?? null,
        uiMode: 'draw',
        canvas: { width: canvasWidth, depth: canvasDepth, pixelsPerMeter: ppm },
        snapEnabled: true,
        snapStep: 0.5,
        constraintMessage: null,
      },
    }

    const session = accountSessionRef.current
    newRoom.snapshot.floorPlan = newRoom.floorPlan
    try {
      if (isGuestMode) {
        upsertGuestProject(newRoom)
      } else {
        newRoom.id = await saveProjectSnapshot({ uid: session?.uid, name: projectName, snapshot: newRoom.snapshot })
      }
      if (accountSessionRef.current !== session) return false
      setIsImportModalOpen(false)
      navigate(`/app/${encodeURIComponent(newRoom.id)}`)
      return true
    } catch (error) {
      if (accountSessionRef.current === session) setDashboardError(error.message || 'Could not create the project. Please try again.')
      throw error
    }
  }

  const handleQuickAction = (action) => {
    switch (action) {
      case 'new':
        setIsCreateModalOpen(true)
        break
      case 'import':
        setIsImportModalOpen(true)
        break
    }
  }

  return (
    <div className="dashboard-shell">
      {/* Header */}
      <DashboardHeader
        onLogout={handleLogout}
        onCreate={() => setIsCreateModalOpen(true)}
        isGuest={isGuestMode}
      />

      <main id="main-content" tabIndex={-1}>
      {dashboardError && !isCreateModalOpen && !isEditModalOpen && !isDeleteModalOpen && !isImportModalOpen && (
        <div className="dashboard-error" role="alert">
          <span>{dashboardError}</span>
          <button type="button" onClick={() => setDashboardError('')}>
            Dismiss
          </button>
        </div>
      )}

      {/* Quick Actions */}
      <QuickActions onAction={handleQuickAction} isGuest={isGuestMode} profileLabel={profileLabel} />

      {/* Projects Section */}
      <motion.div
        className="dashboard-main"
        initial={reduceMotion ? false : { opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.5 }}
      >
        <div className="dashboard-section-header">
          <motion.h2
            initial={reduceMotion ? false : { opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3, duration: 0.5 }}
          >
            Your Projects
          </motion.h2>
          <p className="dashboard-project-count" role="status">
            {loading ? 'Loading projects…' : `${rooms.length} ${rooms.length === 1 ? 'project' : 'projects'} · newest first`}
          </p>
        </div>

        <ProjectsGrid
          rooms={rooms}
          loading={loading}
          onEdit={handleEditProject}
          onDelete={handleDeleteProject}
          onOpen={handleOpenProject}
          onCreateNew={() => setIsCreateModalOpen(true)}
        />
      </motion.div>
      </main>

      {/* Modals */}
      <CreateProjectModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreate={handleCreateProject}
        error={dashboardError}
      />

      <ConfirmDeleteModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={confirmDeleteProject}
        itemName={roomToDelete?.name || 'this project'}
        error={dashboardError}
      />

      <EditProjectModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSave={confirmEditProject}
        project={roomToEdit}
        error={dashboardError}
      />

      <FloorPlanImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={handleImportProject}
      />
    </div>
  )
}

export default Dashboard