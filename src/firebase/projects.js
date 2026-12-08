import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { db } from './firebase'
import { decodeProjectSnapshot, encodeProjectSnapshot } from '../utils/projectSnapshot'

const PROJECTS_COLLECTION = 'rooms'
const MAX_PROJECT_PAYLOAD_BYTES = 900 * 1024

// Another tab or device wrote this project after the current editor loaded it.
// The editor asks the user which copy to keep instead of overwriting silently.
export class ProjectConflictError extends Error {
  constructor(other) {
    super('This project was changed in another tab or on another device since you opened it.')
    this.name = 'ProjectConflictError'
    this.code = 'project-conflict'
    this.other = other
  }
}

const storedSnapshot = (data) => {
  const snapshot = decodeProjectSnapshot(data?.snapshot ?? {})
  // Legacy documents keep the floor plan in a separate field.
  if (!snapshot.floorPlan && data?.floorPlan) {
    snapshot.floorPlan = decodeProjectSnapshot({ floorPlan: data.floorPlan }).floorPlan
  }
  return snapshot
}

const sameSnapshot = (left, right) =>
  JSON.stringify(decodeProjectSnapshot(left)) === JSON.stringify(decodeProjectSnapshot(right))

export const saveProjectSnapshot = async ({ uid, projectId, name, snapshot, baseline }) => {
  if (!uid) throw new Error('User must be authenticated to save projects.')

  const encoded = encodeProjectSnapshot(snapshot)
  const safeName = (typeof name === 'string' ? name.trim() : '') || 'Untitled Project'
  const basePayload = {
    uid,
    name: safeName,
    snapshot: encoded,
    // Older dashboard clients read this summary directly. It must be encoded
    // too: Firestore rejects arrays nested directly inside arrays.
    floorPlan: encoded.floorPlan ?? null,
    roomCount: encoded.floorPlan?.rooms?.length ?? 0,
  }
  // Reserve headroom below Firestore's 1 MiB document limit for field names,
  // timestamps and SDK encoding. Never silently discard imported model data.
  const size = new TextEncoder().encode(JSON.stringify(basePayload)).byteLength
  if (size > MAX_PROJECT_PAYLOAD_BYTES) {
    throw new Error('This project is too large for cloud saving (900 KiB safe limit). Remove unused imported models or use smaller GLB files, then retry; alternatively save as a guest project. Nothing was saved.')
  }
  if (!db) throw new Error('Firebase is not configured for this deployment.')

  if (projectId) {
    const projectRef = doc(db, PROJECTS_COLLECTION, projectId)
    const existing = await getDoc(projectRef)
    if (existing.exists() && existing.data()?.uid !== uid) {
      throw new Error('You do not have permission to edit this project.')
    }
    if (existing.exists()) {
      // `baseline` is the copy this editor started from. When another tab or
      // device has saved since, refuse the write and hand the other copy back
      // so the user can choose. Omitting `baseline` is the explicit
      // "Keep mine" overwrite.
      if (baseline && !sameSnapshot(baseline, storedSnapshot(existing.data()))) {
        throw new ProjectConflictError({
          name: existing.data()?.name || 'Untitled Project',
          snapshot: storedSnapshot(existing.data()),
        })
      }
      // Top-level update replaces the entire snapshot map. Recursive merge
      // would resurrect removed textureUrl fields and deleted library entries.
      await updateDoc(projectRef, { ...basePayload, updatedAt: serverTimestamp() })
    } else {
      await setDoc(projectRef, { ...basePayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    }
    return projectId
  }

  const created = await addDoc(collection(db, PROJECTS_COLLECTION), {
    ...basePayload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return created.id
}

export const fetchProjectSnapshot = async ({ uid, projectId }) => {
  if (!uid || !projectId) return null
  if (!db) throw new Error('Firebase is not configured for this deployment.')

  const project = await getDoc(doc(db, PROJECTS_COLLECTION, projectId))
  if (!project.exists()) return null
  const data = project.data()
  if (data.uid !== uid) throw new Error('You do not have permission to access this project.')

  const snapshot = storedSnapshot(data)
  return {
    ...data,
    id: project.id,
    snapshot,
    floorPlan: snapshot.floorPlan ?? null,
  }
}
