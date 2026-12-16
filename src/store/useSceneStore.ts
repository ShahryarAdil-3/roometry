import { create } from 'zustand'
import { persist, type PersistStorage } from 'zustand/middleware'
import {
  DEFAULT_ROOM_TYPE,
  isRoomType,
  normalizeRoomColor,
  type RoomType,
} from '../config/roomTypes'
import {
  getPolygonBounds,
  isFootprintInsidePolygon,
  isSimplePolygon,
  normalizePolygon,
  polygonsOverlap,
  rectPolygon,
  scalePolygon,
  translatePolygon,
  type Point2D,
} from '../utils/roomGeometry'
import { DEFAULT_SUNLIGHT, parseDateParts } from '../utils/sunPosition'
import { DEFAULT_DESIGN_METRICS } from '../utils/designMetrics'
import { sanitizeMaterial, sanitizeMaterialId } from '../utils/materialLibrary'
import { DEFAULT_LIGHTING, sanitizeFixtureLight, sanitizeLighting } from '../utils/lighting'

export type { RoomType }

export type WallKey = 'north' | 'south' | 'east' | 'west'
export type CameraMode = 'orbit' | 'top' | 'firstPerson'
export type UiMode = 'draw' | 'visualize'

export interface RoomDoor {
  id: string
  wall: WallKey
  /** Polygon edge index. Legacy rectangular rooms derive it from `wall`. */
  edgeIndex?: number
  offset: number
  width: number
  height: number
}

export interface RoomWindow {
  id: string
  wall: WallKey
  /** Polygon edge index. Legacy rectangular rooms derive it from `wall`. */
  edgeIndex?: number
  offset: number
  width: number
  height: number
  sill: number
}

export interface FloorPlanRoom {
  id: string
  name: string
  /** Bounding-box origin. Always derived from `vertices`. */
  x: number
  z: number
  /** Bounding-box size. Always derived from `vertices`. */
  width: number
  depth: number
  height: number
  wallThickness: number
  /** Ordered outline in absolute plan metres. Rectangles use four points. */
  vertices?: Point2D[]
  doors: RoomDoor[]
  windows: RoomWindow[]
  type: RoomType
  color: string | null
  notes: string
}

export interface FloorPlanCanvas {
  width: number
  depth: number
  pixelsPerMeter: number
}

export interface MaterialState {
  color: string
  textureUrl?: string
  /** Entry in /materials/catalog.json (separate from legacy texture URLs). */
  materialId?: string
  /** Multiplier on the material's physical tile size; UVs are in metres. */
  textureScale: number
  /** Degrees, applied in physical space before tiling. */
  textureRotation: number
  roughness: number
  metalness: number
}

export interface FixtureLightState {
  enabled: boolean
  intensity: number
  temperature: number
}

export interface LightingSettings {
  enabled: boolean
  exposure: number
  toneMapping: 'aces' | 'agx' | 'neutral'
  daylightIntensity: number
  daylightColor: string
}

export interface WallState extends MaterialState {
  visible: boolean
}

export interface FurnitureItem {
  id: string
  type: string
  roomId: string | null
  position: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
  color?: string
  material?: Partial<MaterialState>
  /** Imported .glb model reference (see ImportedModel). */
  modelId?: string
  /** Entry in /furniture/catalog.json (separate from uploaded modelId). */
  catalogId?: string
  /** Per-placement fixture controls; defaults come from the catalog light. */
  light?: FixtureLightState
  /** Display name for imported models; falls back to `type`. */
  label?: string
}

export interface ImportedModel {
  id: string
  name: string
  /** Data URL for uploads, or an app path for the bundled sample. */
  url: string
  /** Original file size in bytes, when known. */
  size?: number
}

export interface FurniturePlacement {
  type: string
  roomId: string | null
  scale: [number, number, number]
  rotationY: number
  snapToGrid: boolean
  material?: Partial<MaterialState>
  modelId?: string
  catalogId?: string
  light?: FixtureLightState
  label?: string
}

interface CameraPreset {
  position: [number, number, number]
  target: [number, number, number]
  fov: number
}

export interface FirstPersonSettings {
  moveSpeed: number
  sprintMultiplier: number
  jumpVelocity: number
  lookSensitivity: number
  headBobIntensity: number
  headBobFrequency: number
  crouchHeight: number
}

export interface SunlightSettings {
  enabled: boolean
  /** Degrees north positive, -90..90. */
  latitude: number
  /** YYYY-MM-DD. */
  date: string
  /** Minutes after local solar midnight, 0..1439. */
  timeMinutes: number
  animate: boolean
}

export interface DesignMetricsSettings {
  /** Display prefix: a symbol (£, €) or a short code (USD). */
  currency: string
  /** Cost per square metre of floor. */
  floorRate: number
  /** Cost per metre of wall run. */
  wallRate: number
}

interface SceneData {
  walls: Record<WallKey, WallState>
  floor: MaterialState
  ceiling: MaterialState
  furniture: FurnitureItem[]
  importedModels: ImportedModel[]
  furniturePlacement: FurniturePlacement | null
  cameraMode: CameraMode
  cameraPresets: Record<CameraMode, CameraPreset>
  firstPerson: FirstPersonSettings
  sunlight: SunlightSettings
  lighting: LightingSettings
  designMetrics: DesignMetricsSettings
  floorPlan: {
    rooms: FloorPlanRoom[]
    selectedRoomId: string | null
    uiMode: UiMode
    canvas: FloorPlanCanvas
    snapEnabled: boolean
    snapStep: number
    constraintMessage: string | null
  }
}

interface SceneDocument {
  walls: Record<WallKey, WallState>
  floor: MaterialState
  ceiling: MaterialState
  furniture: FurnitureItem[]
  importedModels: ImportedModel[]
  floorPlan: {
    rooms: FloorPlanRoom[]
    canvas: FloorPlanCanvas
  }
}

export interface HistoryState {
  past: SceneDocument[]
  future: SceneDocument[]
  groupKey: string | null
  groupAt: number
}

interface SceneExtras {
  history: HistoryState
  documentRevision: number
  lastSavedRevision: number
  selectedFurnitureId: string | null
}

export type NewRoomInput = Omit<
  FloorPlanRoom,
  'id' | 'name' | 'doors' | 'windows' | 'type' | 'color' | 'notes'
> & {
  id?: string
  name?: string
  doors?: RoomDoor[]
  windows?: RoomWindow[]
  type?: RoomType
  color?: string | null
  notes?: string
}

interface SceneActions {
  setWall: (wall: WallKey, patch: Partial<WallState>) => void
  setFloorMaterial: (patch: Partial<MaterialState>) => void
  setCeilingMaterial: (patch: Partial<MaterialState>) => void
  addFurniture: (item: FurnitureItem) => void
  updateFurniture: (id: string, patch: Partial<Omit<FurnitureItem, 'id'>>) => void
  removeFurniture: (id: string) => void
  addImportedModel: (model: ImportedModel) => void
  removeImportedModel: (id: string) => void
  selectFurniture: (id: string | null) => void
  setFurniturePlacement: (placement: FurniturePlacement | null) => void
  setCameraMode: (mode: CameraMode) => void
  setFirstPersonSettings: (patch: Partial<FirstPersonSettings>) => void
  setSunlight: (patch: Partial<SunlightSettings>) => void
  setLighting: (patch: Partial<LightingSettings>) => void
  setDesignMetrics: (patch: Partial<DesignMetricsSettings>) => void
  setUiMode: (mode: UiMode) => void
  setCanvasSettings: (patch: Partial<FloorPlanCanvas>) => void
  setSnapSettings: (patch: { enabled?: boolean; step?: number }) => void
  clearConstraintMessage: () => void
  createRoom: (room: NewRoomInput) => string | null
  duplicateRoom: (roomId: string) => string | null
  moveRoom: (roomId: string, nextX: number, nextZ: number) => boolean
  updateRoom: (roomId: string, patch: Partial<Omit<FloorPlanRoom, 'id' | 'doors'>>) => void
  removeRoom: (roomId: string) => void
  selectRoom: (roomId: string | null) => void
  setSelectedRoomDimensions: (patch: Partial<Pick<FloorPlanRoom, 'width' | 'depth' | 'height'>>) => void
  upsertDoor: (roomId: string, door: Omit<RoomDoor, 'id'> & { id?: string }) => void
  removeDoor: (roomId: string, doorId: string) => void
  upsertWindow: (roomId: string, window: Omit<RoomWindow, 'id'> & { id?: string }) => void
  removeWindow: (roomId: string, windowId: string) => void
  undo: () => void
  redo: () => void
  clearHistory: () => void
  markSaved: (revision: number) => void
  resetScene: () => void
}

export type SceneState = SceneData & SceneExtras & SceneActions

const cameraPresets: Record<CameraMode, CameraPreset> = {
  orbit: {
    position: [5, 3, 6],
    target: [0, 1.4, 0],
    fov: 50,
  },
  top: {
    position: [0, 10, 0.001],
    target: [0, 0, 0],
    fov: 45,
  },
  firstPerson: {
    position: [0, 1.7, 2.5],
    target: [0, 1.7, 0],
    fov: 65,
  },
}

// Dimensions used by the 3D scene when no floor-plan room is selected (for
// example on a brand-new scene). The selected floor-plan room is otherwise the
// only source of truth for width/depth/height.
export const DEFAULT_ROOM_DIMENSIONS = {
  width: 8,
  depth: 8,
  height: 3,
} as const

const MIN_ROOM_WIDTH = 1
const MIN_ROOM_DEPTH = 1
const MIN_ROOM_HEIGHT = 2
const MIN_DOOR_WIDTH = 0.6
const MIN_DOOR_HEIGHT = 1.8
const MIN_WINDOW_WIDTH = 0.4
const MIN_WINDOW_HEIGHT = 0.3
const WALL_KEYS: WallKey[] = ['north', 'south', 'east', 'west']
const MIN_CANVAS_SIZE = 6
const MAX_CANVAS_SIZE = 200
const MIN_PIXELS_PER_METER = 16
const MAX_PIXELS_PER_METER = 140
const MIN_SNAP_STEP = 0.01
const MAX_SNAP_STEP = 1
const DEFAULT_SNAP_STEP = 0.1
const HISTORY_LIMIT = 50
const HISTORY_GROUP_WINDOW_MS = 900

let roomSequence = 0
const newRoomId = () => `room-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${++roomSequence}`}`

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

// FileReader may use octet-stream for .glb files with no registered MIME type.
// Never accept remote, protocol-relative, blob, or arbitrary app URLs from saves.
export const isSafeImportedModelUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') return false
  if (value === '/models/sample-chair.glb') return true
  if (!/^data:(?:model\/gltf-binary|application\/octet-stream);base64,/.test(value)) return false
  const encoded = value.slice(value.indexOf(',') + 1)
  return encoded.length > 0 && encoded.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
}

const isImportedModel = (value: unknown): value is ImportedModel =>
  isRecord(value) && typeof value.id === 'string' && value.id.length > 0 &&
  typeof value.name === 'string' && isSafeImportedModelUrl(value.url) &&
  (value.size === undefined || typeof value.size === 'number' && Number.isFinite(value.size) && value.size >= 0)

const isVector3 = (value: unknown): value is [number, number, number] =>
  Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)

const isFurnitureItem = (value: unknown): value is FurnitureItem =>
  isRecord(value) && typeof value.id === 'string' && value.id.length > 0 &&
  typeof value.type === 'string' && isVector3(value.position) &&
  isVector3(value.rotation) && isVector3(value.scale) && value.scale.every((entry) => entry > 0)

const withSanitizedFurnitureMetadata = (item: FurnitureItem): FurnitureItem => {
  const next = { ...item }
  const catalogId = sanitizeMaterialId(item.catalogId)
  if (catalogId) next.catalogId = catalogId
  else delete next.catalogId
  if (isRecord(item.light)) next.light = sanitizeFixtureLight(item.light)
  else delete next.light
  if (item.modelId) delete next.catalogId
  if (item.material !== undefined) {
    next.material = sanitizeMaterial(item.material)
  }
  return next
}

const sameMaterial = (a: MaterialState, b: MaterialState) =>
  a.color === b.color && a.textureUrl === b.textureUrl && a.materialId === b.materialId &&
  a.roughness === b.roughness && a.metalness === b.metalness &&
  a.textureScale === b.textureScale && a.textureRotation === b.textureRotation

// This small external error store intentionally bypasses persist's setState:
// reporting a quota failure must not trigger another cache write recursively.
let sceneStorageError: string | null = null
const storageErrorListeners = new Set<() => void>()
export const getSceneStorageError = () => sceneStorageError
export const subscribeSceneStorageError = (listener: () => void) => {
  storageErrorListeners.add(listener)
  return () => { storageErrorListeners.delete(listener) }
}
const reportStorageError = (message: string | null) => {
  if (message === sceneStorageError) return
  sceneStorageError = message
  storageErrorListeners.forEach((listener) => listener())
}
const safeSceneStorage: PersistStorage<unknown> = {
  getItem: (name) => {
    try {
      const raw = localStorage.getItem(name)
      if (raw === null) return null
      const parsed: unknown = JSON.parse(raw)
      if (!isRecord(parsed) || !isRecord(parsed.state)) throw new Error('Invalid scene cache')
      reportStorageError(null)
      return { state: parsed.state, version: typeof parsed.version === 'number' ? parsed.version : 0 }
    } catch {
      reportStorageError('The scene cache could not be read. Saved projects are unchanged.')
      return null
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, JSON.stringify(value))
      reportStorageError(null)
    } catch {
      reportStorageError('The scene cache could not be saved. Browser storage may be full or unavailable; save your project before leaving.')
    }
  },
  removeItem: (name) => {
    try { localStorage.removeItem(name); reportStorageError(null) }
    catch { reportStorageError('The scene cache could not be cleared. Browser storage is unavailable.') }
  },
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const toFinite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback)
const clampFinite = (value: number, fallback: number, min: number, max: number) =>
  clamp(toFinite(value, fallback), min, max)
const roundToStep = (value: number, step: number) => {
  const safeStep = Math.max(MIN_SNAP_STEP, step)
  return Number((Math.round(value / safeStep) * safeStep).toFixed(4))
}
const effectiveSnapStep = (state: Pick<SceneState, 'floorPlan'>) =>
  state.floorPlan.snapEnabled
    ? clampFinite(state.floorPlan.snapStep, DEFAULT_SNAP_STEP, MIN_SNAP_STEP, MAX_SNAP_STEP)
    : MIN_SNAP_STEP
// Kept only for migrating old saved geometry, which was stored on whole metres.
const legacySnapToMeter = (value: number) => Math.round(value)

export const sanitizeSunlight = (
  value?: Partial<SunlightSettings> | null,
): SunlightSettings => {
  const latitude =
    typeof value?.latitude === 'number' ? value.latitude : DEFAULT_SUNLIGHT.latitude
  const timeMinutes =
    typeof value?.timeMinutes === 'number' ? value.timeMinutes : DEFAULT_SUNLIGHT.timeMinutes

  return {
    enabled: Boolean(value?.enabled),
    latitude: clampFinite(latitude, DEFAULT_SUNLIGHT.latitude, -90, 90),
    date: parseDateParts(value?.date) ? (value?.date as string) : DEFAULT_SUNLIGHT.date,
    timeMinutes: Math.round(clampFinite(timeMinutes, DEFAULT_SUNLIGHT.timeMinutes, 0, 1439)),
    animate: Boolean(value?.animate),
  }
}

const roundRate = (value: number) => Math.round(value * 100) / 100

export const sanitizeDesignMetrics = (
  value?: Partial<DesignMetricsSettings> | null,
): DesignMetricsSettings => ({
  currency:
    typeof value?.currency === 'string' && value.currency.trim()
      ? value.currency.trim().slice(0, 4)
      : DEFAULT_DESIGN_METRICS.currency,
  floorRate: roundRate(
    clampFinite(
      typeof value?.floorRate === 'number' ? value.floorRate : DEFAULT_DESIGN_METRICS.floorRate,
      DEFAULT_DESIGN_METRICS.floorRate,
      0,
      100_000,
    ),
  ),
  wallRate: roundRate(
    clampFinite(
      typeof value?.wallRate === 'number' ? value.wallRate : DEFAULT_DESIGN_METRICS.wallRate,
      DEFAULT_DESIGN_METRICS.wallRate,
      0,
      100_000,
    ),
  ),
})

const roundGeometry = (value: number) => Number(value.toFixed(4))

export const getRoomPolygon = (room: Partial<FloorPlanRoom>): Point2D[] => {
  const vertices = Array.isArray(room.vertices) ? normalizePolygon(room.vertices) : []
  if (vertices.length >= 3) {
    return vertices
  }

  return rectPolygon(
    room.x ?? 0,
    room.z ?? 0,
    Math.max(0.05, room.width ?? 4),
    Math.max(0.05, room.depth ?? 4),
  )
}

const replaceRoomPosition = (
  room: FloorPlanRoom,
  x: number,
  z: number,
): FloorPlanRoom => {
  const dx = x - room.x
  const dz = z - room.z
  const vertices = room.vertices ? translatePolygon(room.vertices, dx, dz) : room.vertices

  return {
    ...room,
    x: roundGeometry(x),
    z: roundGeometry(z),
    vertices,
  }
}

const polygonsMatch = (a: Point2D[] | undefined, b: Point2D[] | undefined) => {
  if (!a || !b || a.length !== b.length) {
    return a === b
  }

  return a.every(([x, z], index) => x === b[index][0] && z === b[index][1])
}

const isWallKey = (value: unknown): value is WallKey =>
  typeof value === 'string' && WALL_KEYS.includes(value as WallKey)

const wallSpan = (room: Pick<FloorPlanRoom, 'width' | 'depth'>, wall: WallKey) =>
  wall === 'north' || wall === 'south' ? room.width : room.depth

const sanitizeEdgeIndex = (value: unknown, room: FloorPlanRoom) => {
  const count = room.vertices?.length ?? 0
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < count
    ? (value as number)
    : undefined
}

const openingSpan = (room: FloorPlanRoom, wall: WallKey, edgeIndex?: number) => {
  if (edgeIndex !== undefined && room.vertices && room.vertices.length > edgeIndex) {
    const start = room.vertices[edgeIndex]
    const end = room.vertices[(edgeIndex + 1) % room.vertices.length]
    return Math.hypot(end[0] - start[0], end[1] - start[1])
  }
  return wallSpan(room, wall)
}

const doorOffsetLimit = (
  room: FloorPlanRoom,
  wall: WallKey,
  doorWidth: number,
  edgeIndex?: number,
) => Math.max(0, openingSpan(room, wall, edgeIndex) / 2 - doorWidth / 2)

const sanitizeDoor = (
  room: FloorPlanRoom,
  door: Partial<RoomDoor> & { id?: string },
): RoomDoor => {
  const wall = isWallKey(door.wall) ? door.wall : 'north'
  const edgeIndex = sanitizeEdgeIndex(door.edgeIndex, room)
  const maxWidth = Math.max(MIN_DOOR_WIDTH, openingSpan(room, wall, edgeIndex) - 0.2)
  const width = clampFinite(door.width ?? 1, 1, MIN_DOOR_WIDTH, maxWidth)
  const height = clampFinite(
    door.height ?? 2.1,
    2.1,
    MIN_DOOR_HEIGHT,
    Math.max(MIN_DOOR_HEIGHT, room.height - 0.1),
  )
  const offsetLimit = doorOffsetLimit(room, wall, width, edgeIndex)

  return {
    id: door.id ?? `${wall}-door-${Date.now()}`,
    wall,
    ...(edgeIndex !== undefined ? { edgeIndex } : {}),
    offset: roundToStep(clampFinite(door.offset ?? 0, 0, -offsetLimit, offsetLimit), MIN_SNAP_STEP),
    width,
    height,
  }
}

const sanitizeWindow = (
  room: FloorPlanRoom,
  window: Partial<RoomWindow> & { id?: string },
  fallbackId?: string,
): RoomWindow => {
  const wall = isWallKey(window.wall) ? window.wall : 'north'
  const edgeIndex = sanitizeEdgeIndex(window.edgeIndex, room)
  const maxWidth = Math.max(MIN_WINDOW_WIDTH, openingSpan(room, wall, edgeIndex) - 0.2)
  const width = clampFinite(window.width ?? 1.2, 1.2, MIN_WINDOW_WIDTH, maxWidth)
  const sill = clampFinite(window.sill ?? 0.9, 0.9, 0, Math.max(0, room.height - MIN_WINDOW_HEIGHT))
  const height = clampFinite(
    window.height ?? 1.2,
    1.2,
    MIN_WINDOW_HEIGHT,
    Math.max(MIN_WINDOW_HEIGHT, room.height - sill - 0.1),
  )
  const offsetLimit = doorOffsetLimit(room, wall, width, edgeIndex)

  return {
    id: window.id ?? fallbackId ?? `${wall}-window-${Date.now()}`,
    wall,
    ...(edgeIndex !== undefined ? { edgeIndex } : {}),
    offset: roundToStep(clampFinite(window.offset ?? 0, 0, -offsetLimit, offsetLimit), MIN_SNAP_STEP),
    width,
    height,
    sill,
  }
}

const sanitizeRoomWindows = (
  room: FloorPlanRoom,
  windows: unknown,
): RoomWindow[] =>
  (Array.isArray(windows) ? windows : [])
    .filter((window): window is Partial<RoomWindow> => Boolean(window) && typeof window === 'object')
    .map((window, index) => sanitizeWindow(room, window, `window-${index}`))

export const normalizeRoom = (room: Partial<FloorPlanRoom>): FloorPlanRoom => {
  room = isRecord(room) ? room : {}
  const candidateVertices = Array.isArray(room.vertices) ? normalizePolygon(room.vertices) : []
  const hasPolygon = candidateVertices.length >= 3 && isSimplePolygon(candidateVertices)
  const bounds = hasPolygon ? getPolygonBounds(candidateVertices) : null
  const x = roundGeometry(bounds ? bounds.x : toFinite(room.x ?? 0, 0))
  const z = roundGeometry(bounds ? bounds.z : toFinite(room.z ?? 0, 0))
  const width = roundGeometry(
    Math.max(0.05, bounds ? bounds.width : toFinite(room.width ?? 4, 4)),
  )
  const depth = roundGeometry(
    Math.max(0.05, bounds ? bounds.depth : toFinite(room.depth ?? 4, 4)),
  )
  const vertices = hasPolygon ? candidateVertices : rectPolygon(x, z, width, depth)

  const draft: FloorPlanRoom = {
    ...room,
    id: room.id ?? newRoomId(),
    name: room.name ?? 'Room',
    x,
    z,
    width,
    depth,
    vertices,
    height: room.height ?? 2.7,
    wallThickness: room.wallThickness ?? 0.15,
    doors: [],
    windows: [],
    type: isRoomType(room.type) ? room.type : DEFAULT_ROOM_TYPE,
    color: normalizeRoomColor(room.color),
    notes: typeof room.notes === 'string' ? room.notes.slice(0, 500) : '',
  }

  const base: FloorPlanRoom = {
    ...draft,
    doors: Array.isArray(room.doors)
      ? room.doors.map((door, index) =>
          sanitizeDoor(draft, { ...door, id: door?.id ?? `door-${index}` }),
        )
      : [],
  }

  return {
    ...base,
    windows: sanitizeRoomWindows(base, room.windows),
  }
}

const sanitizeRoomDimensions = (
  room: Pick<FloorPlanRoom, 'width' | 'depth' | 'height'>,
  step = DEFAULT_SNAP_STEP,
) => ({
  width: Math.max(
    MIN_ROOM_WIDTH,
    roundToStep(clampFinite(room.width, MIN_ROOM_WIDTH, MIN_ROOM_WIDTH, 1000), step),
  ),
  depth: Math.max(
    MIN_ROOM_DEPTH,
    roundToStep(clampFinite(room.depth, MIN_ROOM_DEPTH, MIN_ROOM_DEPTH, 1000), step),
  ),
  height: clampFinite(room.height, MIN_ROOM_HEIGHT, MIN_ROOM_HEIGHT, 1000),
})

const sanitizeCanvas = (canvas: FloorPlanCanvas): FloorPlanCanvas => ({
  width: clampFinite(canvas.width, 18, MIN_CANVAS_SIZE, MAX_CANVAS_SIZE),
  depth: clampFinite(canvas.depth, 14, MIN_CANVAS_SIZE, MAX_CANVAS_SIZE),
  pixelsPerMeter: clampFinite(canvas.pixelsPerMeter, 36, MIN_PIXELS_PER_METER, MAX_PIXELS_PER_METER),
})

const clampRoomToCanvas = (room: FloorPlanRoom, canvas: FloorPlanCanvas): FloorPlanRoom => {
  const minX = -canvas.width / 2
  const minZ = -canvas.depth / 2
  const maxX = canvas.width / 2 - room.width
  const maxZ = canvas.depth / 2 - room.depth
  const x = clamp(room.x, minX, maxX)
  const z = clamp(room.z, minZ, maxZ)

  if (x === room.x && z === room.z) {
    return room
  }
  return replaceRoomPosition(room, x, z)
}

const roomsOverlap = (a: FloorPlanRoom, b: FloorPlanRoom) =>
  polygonsOverlap(getRoomPolygon(a), getRoomPolygon(b))

const validateRoomPlacement = (
  room: FloorPlanRoom,
  rooms: FloorPlanRoom[],
  canvas: FloorPlanCanvas,
  ignoreRoomId?: string,
): string | null => {
  const minX = -canvas.width / 2
  const minZ = -canvas.depth / 2
  const maxX = canvas.width / 2
  const maxZ = canvas.depth / 2

  if (room.x < minX || room.z < minZ || room.x + room.width > maxX || room.z + room.depth > maxZ) {
    return 'Room must stay inside canvas boundaries.'
  }

  for (const otherRoom of rooms) {
    if (otherRoom.id === ignoreRoomId) {
      continue
    }

    if (roomsOverlap(room, otherRoom)) {
      return `Room overlaps with ${otherRoom.name}.`
    }
  }

  return null
}

const createEmptyHistory = (): HistoryState => ({
  past: [],
  future: [],
  groupKey: null,
  groupAt: 0,
})

const captureDocument = (
  state: Pick<SceneState, 'walls' | 'floor' | 'ceiling' | 'furniture' | 'importedModels' | 'floorPlan'>,
): SceneDocument =>
  JSON.parse(
    JSON.stringify({
      walls: state.walls,
      floor: state.floor,
      ceiling: state.ceiling,
      furniture: state.furniture,
      importedModels: state.importedModels,
      floorPlan: {
        rooms: state.floorPlan.rooms,
        canvas: state.floorPlan.canvas,
      },
    }),
  )

const recordHistory = (state: SceneState, groupKey: string | null = null) => {
  const now = Date.now()
  const continuesGroup =
    groupKey !== null &&
    state.history.groupKey === groupKey &&
    now - state.history.groupAt <= HISTORY_GROUP_WINDOW_MS

  if (continuesGroup) {
    return {
      history: { ...state.history, groupAt: now },
      documentRevision: state.documentRevision + 1,
    }
  }

  return {
    history: {
      past: [...state.history.past, captureDocument(state)].slice(-HISTORY_LIMIT),
      future: [],
      groupKey,
      groupAt: now,
    },
    documentRevision: state.documentRevision + 1,
  }
}

const reconcileSelection = (rooms: FloorPlanRoom[], selectedRoomId: string | null) => {
  if (selectedRoomId && rooms.some((room) => room.id === selectedRoomId)) {
    return selectedRoomId
  }
  return rooms[0]?.id ?? null
}

const restoreDocument = (state: SceneState, document: SceneDocument) => ({
  walls: document.walls,
  floor: document.floor,
  ceiling: document.ceiling,
  furniture: document.furniture,
  importedModels: document.importedModels,
  selectedFurnitureId: document.furniture.some((item) => item.id === state.selectedFurnitureId)
    ? state.selectedFurnitureId : null,
  furniturePlacement: null,
  floorPlan: {
    ...state.floorPlan,
    rooms: document.floorPlan.rooms,
    canvas: document.floorPlan.canvas,
    selectedRoomId: reconcileSelection(
      document.floorPlan.rooms,
      state.floorPlan.selectedRoomId,
    ),
    constraintMessage: null,
  },
})



const getFurnitureHalfExtents = (item: FurnitureItem) => ({
  x: Math.abs(item.scale?.[0] ?? 1) * 0.5,
  y: Math.abs(item.scale?.[1] ?? 1) * 0.5,
  z: Math.abs(item.scale?.[2] ?? 1) * 0.5,
})

const isFurnitureInsideRoom = (item: FurnitureItem, room: FloorPlanRoom) => {
  const half = getFurnitureHalfExtents(item)
  const y = item.position[1]

  const insideY = y - half.y >= 0 && y + half.y <= room.height
  if (!insideY) {
    return false
  }

  return isFurnitureFootprintInsideRoom(item, room)
}

const isFurnitureFootprintInsideRoom = (item: FurnitureItem, room: FloorPlanRoom) => {
  const half = getFurnitureHalfExtents(item)
  const [x, , z] = item.position
  const polygon = getRoomPolygon(room)
  const bounds = getPolygonBounds(polygon)
  const localPolygon = translatePolygon(polygon, -bounds.centerX, -bounds.centerZ)

  return isFootprintInsidePolygon(
    [x, z],
    half.x,
    half.z,
    item.rotation?.[1] ?? 0,
    localPolygon,
  )
}

export const createInitialSceneData = (): SceneData => ({
  walls: {
    north: { color: '#ece7de', roughness: 0.95, metalness: 0, textureScale: 1, textureRotation: 0, visible: true },
    south: { color: '#ece7de', roughness: 0.95, metalness: 0, textureScale: 1, textureRotation: 0, visible: true },
    east: { color: '#ece7de', roughness: 0.95, metalness: 0, textureScale: 1, textureRotation: 0, visible: true },
    west: { color: '#ece7de', roughness: 0.95, metalness: 0, textureScale: 1, textureRotation: 0, visible: true },
  },
  floor: {
    color: '#8b6f52',
    roughness: 0.9,
    metalness: 0.05,
    textureScale: 1,
    textureRotation: 0,
  },
  ceiling: {
    color: '#f8f8f8',
    roughness: 1,
    metalness: 0,
    textureScale: 1,
    textureRotation: 0,
  },
  furniture: [],
  importedModels: [],
  furniturePlacement: null,
  cameraMode: 'orbit',
  cameraPresets: JSON.parse(JSON.stringify(cameraPresets)),
  firstPerson: {
    moveSpeed: 2.6,
    sprintMultiplier: 1.73,
    jumpVelocity: 4.2,
    lookSensitivity: 1,
    headBobIntensity: 0.04,
    headBobFrequency: 9,
    crouchHeight: 1.2,
  },
  sunlight: sanitizeSunlight(DEFAULT_SUNLIGHT),
  lighting: sanitizeLighting(DEFAULT_LIGHTING),
  designMetrics: sanitizeDesignMetrics(DEFAULT_DESIGN_METRICS),
  floorPlan: {
    rooms: [],
    selectedRoomId: null,
    uiMode: 'draw',
    canvas: {
      width: 18,
      depth: 14,
      pixelsPerMeter: 36,
    },
    snapEnabled: true,
    snapStep: 0.1,
    constraintMessage: null,
  },
})

// Hydration is deliberately forgiving, unlike project import. Only known data
// fields of the right shape are accepted; persisted actions/history are ignored.
const mergeCachedFields = <T extends object>(defaults: T, incoming: unknown): T => {
  if (!isRecord(incoming)) return { ...defaults }
  const result = { ...defaults } as Record<string, unknown>
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = incoming[key]
    if (isRecord(fallback)) result[key] = mergeCachedFields(fallback, value)
    else if (Array.isArray(fallback) || fallback === null) continue
    else if (typeof value === typeof fallback && (typeof value !== 'number' || Number.isFinite(value))) result[key] = value
  }
  return result as T
}

const cachedMaterial = <T extends MaterialState>(defaults: T, incoming: unknown): T =>
  sanitizeMaterial(incoming, defaults) as T

const sanitizeCachedScene = (incoming: unknown, version = 12): SceneData => {
  const defaults = createInitialSceneData()
  const raw = isRecord(incoming) ? incoming : {}
  const plan = isRecord(raw.floorPlan) ? raw.floorPlan : {}
  const result = mergeCachedFields(defaults, raw)
  result.floor = cachedMaterial(defaults.floor, raw.floor)
  result.ceiling = cachedMaterial(defaults.ceiling, raw.ceiling)
  for (const wall of WALL_KEYS) {
    const rawWall = isRecord(raw.walls) ? raw.walls[wall] : undefined
    const sanitizedWall = cachedMaterial(defaults.walls[wall], rawWall)
    // sanitizeMaterial only covers material fields; wall visibility is part of
    // the wall state and must survive hydration or every wall renders hidden.
    result.walls[wall] = {
      ...sanitizedWall,
      visible: isRecord(rawWall) && typeof rawWall.visible === 'boolean'
        ? rawWall.visible
        : defaults.walls[wall].visible,
    }
  }
  result.cameraMode = ['orbit', 'top', 'firstPerson'].includes(String(raw.cameraMode)) ? raw.cameraMode as CameraMode : defaults.cameraMode
  result.sunlight = sanitizeSunlight(isRecord(raw.sunlight) ? raw.sunlight : undefined)
  result.lighting = sanitizeLighting(isRecord(raw.lighting) ? raw.lighting : undefined)
  result.designMetrics = sanitizeDesignMetrics(isRecord(raw.designMetrics) ? raw.designMetrics : undefined)
  result.importedModels = (Array.isArray(raw.importedModels) ? raw.importedModels : [])
    .filter(isImportedModel).filter((model, index, models) => models.findIndex((entry) => entry.id === model.id) === index)
    .map((model) => ({ id: model.id, name: model.name, url: model.url, ...(model.size === undefined ? {} : { size: model.size }) }))
  const rooms = (Array.isArray(plan.rooms) ? plan.rooms : []).filter(isRecord).map((room, index) => {
    const base = normalizeRoom({ id: typeof room.id === 'string' && room.id ? room.id : newRoomId(), name: `Room ${index + 1}` })
    const picked = mergeCachedFields(base, room)
    const vertices = Array.isArray(room.vertices) ? room.vertices.map((point: unknown) =>
      isRecord(point) ? [point.x, point.z] : point) : undefined
    if (vertices?.every((point: unknown) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite))) picked.vertices = vertices as Point2D[]
    picked.doors = (Array.isArray(room.doors) ? room.doors : []).filter(isRecord) as unknown as RoomDoor[]
    picked.windows = (Array.isArray(room.windows) ? room.windows : []).filter(isRecord) as unknown as RoomWindow[]
    picked.color = normalizeRoomColor(room.color)
    if (version < 7 && !vertices) {
      picked.x = legacySnapToMeter(picked.x)
      picked.z = legacySnapToMeter(picked.z)
      picked.width = Math.max(MIN_ROOM_WIDTH, legacySnapToMeter(picked.width))
      picked.depth = Math.max(MIN_ROOM_DEPTH, legacySnapToMeter(picked.depth))
    }
    // The baseline rectangle is not stored geometry.
    if (!vertices) delete picked.vertices
    return normalizeRoom(picked)
  }).filter((room, index, list) => list.findIndex((entry) => entry.id === room.id) === index)
  result.floorPlan.rooms = rooms
  result.floorPlan.canvas = sanitizeCanvas(result.floorPlan.canvas)
  result.floorPlan.selectedRoomId = reconcileSelection(rooms, typeof plan.selectedRoomId === 'string' ? plan.selectedRoomId : null)
  result.floorPlan.uiMode = plan.uiMode === 'visualize' ? 'visualize' : 'draw'
  result.floorPlan.snapStep = clampFinite(result.floorPlan.snapStep, DEFAULT_SNAP_STEP, MIN_SNAP_STEP, MAX_SNAP_STEP)
  result.floorPlan.constraintMessage = null
  result.furniture = (Array.isArray(raw.furniture) ? raw.furniture : []).filter(isFurnitureItem)
    .filter((item) => !item.modelId || result.importedModels.some((model) => model.id === item.modelId))
    .filter((item, index, list) => list.findIndex((entry) => entry.id === item.id) === index)
    .map((item) => ({
      id: item.id, type: item.type,
      roomId: typeof item.roomId === 'string' ? item.roomId : version < 12 ? result.floorPlan.selectedRoomId : null,
      position: [...item.position] as FurnitureItem['position'], rotation: [...item.rotation] as FurnitureItem['rotation'], scale: [...item.scale] as FurnitureItem['scale'],
      ...(typeof item.color === 'string' ? { color: item.color } : {}),
      ...(typeof item.label === 'string' ? { label: item.label } : {}),
      ...(item.modelId ? { modelId: item.modelId } : {}),
      ...(sanitizeMaterialId(item.catalogId) ? { catalogId: sanitizeMaterialId(item.catalogId) } : {}),
      ...(isRecord(item.light) ? { light: sanitizeFixtureLight(item.light) } : {}),
      ...(isRecord(item.material) ? { material: cachedMaterial(defaults.floor, item.material) } : {}),
    }))
  return result
}

const createInitialState = (
  set: (partial: ((state: SceneState) => Partial<SceneState> | SceneState) | Partial<SceneState> | SceneState) => void,
  get: () => SceneState,
): SceneState => ({
  ...createInitialSceneData(),
  history: createEmptyHistory(),
  documentRevision: 0,
  lastSavedRevision: 0,
  selectedFurnitureId: null,

  setWall: (wall, patch) =>
    set((state) => {
      const currentWall = state.walls[wall]
      const candidate = { ...currentWall, ...patch }
      const nextWall: WallState = {
        ...sanitizeMaterial(candidate, currentWall),
        visible: patch.visible === undefined ? currentWall.visible : Boolean(patch.visible),
      }
      if (sameMaterial(nextWall, currentWall) && nextWall.visible === currentWall.visible) {
        return state
      }

      return {
        walls: {
          ...state.walls,
          [wall]: nextWall,
        },
        ...recordHistory(state, `wall:${wall}:${Object.keys(patch).sort().join(',')}`),
      }
    }),

  setFloorMaterial: (patch) =>
    set((state) => {
      const nextFloor = sanitizeMaterial({ ...state.floor, ...patch }, state.floor) as MaterialState
      if (sameMaterial(nextFloor, state.floor)) {
        return state
      }

      return {
        floor: nextFloor,
        ...recordHistory(state, `material:floor:${Object.keys(patch).sort().join(',')}`),
      }
    }),

  setCeilingMaterial: (patch) =>
    set((state) => {
      const nextCeiling = sanitizeMaterial({ ...state.ceiling, ...patch }, state.ceiling) as MaterialState
      if (sameMaterial(nextCeiling, state.ceiling)) {
        return state
      }

      return {
        ceiling: nextCeiling,
        ...recordHistory(state, `material:ceiling:${Object.keys(patch).sort().join(',')}`),
      }
    }),

  addFurniture: (item) =>
    set((state) => {
      if (!isFurnitureItem(item) || state.furniture.some((entry) => entry.id === item.id)) return state
      if (item.modelId && !state.importedModels.some((model) => model.id === item.modelId)) return state
      const nextItem = withSanitizedFurnitureMetadata({ ...item, roomId: item.roomId ?? state.floorPlan.selectedRoomId ?? null })
      const room = state.floorPlan.rooms.find((entry) => entry.id === nextItem.roomId)
      // Insertion checks the rotated plan footprint. Legacy furniture may use
      // a different vertical anchor, so retain the existing resize height check.
      if (room && !isFurnitureFootprintInsideRoom(nextItem, room)) {
        return { floorPlan: { ...state.floorPlan, constraintMessage: `${item.type} must fit inside ${room.name}.` } }
      }
      return {
        furniture: [...state.furniture, nextItem],
        floorPlan: { ...state.floorPlan, constraintMessage: null },
        ...recordHistory(state),
      }
    }),

  selectFurniture: (id) =>
    set((state) =>
      state.selectedFurnitureId === id ? state : { selectedFurnitureId: id },
    ),

  setFurniturePlacement: (placement) =>
    set(() => ({
      furniturePlacement: placement,
    })),

  updateFurniture: (id, patch) =>
    set((state) => {
      const index = state.furniture.findIndex((item) => item.id === id)
      if (index < 0) {
        return state
      }

      const nextFurniture = [...state.furniture]
      const candidate = { ...nextFurniture[index], ...patch }
      nextFurniture[index] = withSanitizedFurnitureMetadata(candidate)
      if (JSON.stringify(nextFurniture[index]) === JSON.stringify(state.furniture[index])) {
        return state
      }

      return {
        furniture: nextFurniture,
        ...recordHistory(
          state,
          `furniture:update:${id}:${Object.keys(patch).sort().join(',')}`,
        ),
      }
    }),

  removeFurniture: (id) =>
    set((state) => {
      const nextFurniture = state.furniture.filter((item) => item.id !== id)
      if (nextFurniture.length === state.furniture.length) {
        return state
      }

      return {
        furniture: nextFurniture,
        ...recordHistory(state),
      }
    }),

  addImportedModel: (model) =>
    set((state) => {
      if (!isImportedModel(model)) throw new Error('Imported model must use a bundled sample or a valid GLB data URL.')
      if (state.importedModels.some((entry) => entry.id === model.id)) return state
      return { importedModels: [...state.importedModels, { ...model }], ...recordHistory(state) }
    }),

  removeImportedModel: (id) =>
    set((state) => {
      if (!state.importedModels.some((entry) => entry.id === id)) return state
      const furniture = state.furniture.filter((item) => item.modelId !== id)
      return {
        importedModels: state.importedModels.filter((entry) => entry.id !== id),
        furniture,
        selectedFurnitureId: furniture.some((item) => item.id === state.selectedFurnitureId) ? state.selectedFurnitureId : null,
        furniturePlacement: state.furniturePlacement?.modelId === id ? null : state.furniturePlacement,
        ...recordHistory(state),
      }
    }),

  setCameraMode: (mode) =>
    set((state) => {
      if (state.cameraMode === mode) {
        return state
      }

      return {
        cameraMode: mode,
      }
    }),

  setFirstPersonSettings: (patch) =>
    set((state) => {
      const next = { ...state.firstPerson, ...patch }
      if (
        next.moveSpeed === state.firstPerson.moveSpeed &&
        next.sprintMultiplier === state.firstPerson.sprintMultiplier &&
        next.jumpVelocity === state.firstPerson.jumpVelocity &&
        next.lookSensitivity === state.firstPerson.lookSensitivity &&
        next.headBobIntensity === state.firstPerson.headBobIntensity &&
        next.headBobFrequency === state.firstPerson.headBobFrequency &&
        next.crouchHeight === state.firstPerson.crouchHeight
      ) {
        return state
      }

      return { firstPerson: next }
    }),

  // Study settings are saved content, but do not consume undo steps.
  // Animate-only changes and time ticks during animation remain transient.
  setSunlight: (patch) =>
    set((state) => {
      const next = sanitizeSunlight({ ...state.sunlight, ...patch })
      if (
        next.enabled === state.sunlight.enabled &&
        next.latitude === state.sunlight.latitude &&
        next.date === state.sunlight.date &&
        next.timeMinutes === state.sunlight.timeMinutes &&
        next.animate === state.sunlight.animate
      ) {
        return state
      }

      const contentChanged = next.enabled !== state.sunlight.enabled ||
        next.latitude !== state.sunlight.latitude || next.date !== state.sunlight.date ||
        (!state.sunlight.animate && next.timeMinutes !== state.sunlight.timeMinutes)
      return { sunlight: next, documentRevision: state.documentRevision + (contentChanged ? 1 : 0) }
    }),

  // Lighting-mode settings persist with the project but stay outside undo,
  // matching the sunlight study. Every accepted change marks content dirty.
  setLighting: (patch) =>
    set((state) => {
      const next = sanitizeLighting({ ...state.lighting, ...patch })
      if (
        next.enabled === state.lighting.enabled &&
        next.exposure === state.lighting.exposure &&
        next.toneMapping === state.lighting.toneMapping &&
        next.daylightIntensity === state.lighting.daylightIntensity &&
        next.daylightColor === state.lighting.daylightColor
      ) {
        return state
      }
      return { lighting: next, documentRevision: state.documentRevision + 1 }
    }),

  // Estimate settings also dirty saved content without consuming undo steps.
  setDesignMetrics: (patch) =>
    set((state) => {
      const next = sanitizeDesignMetrics({ ...state.designMetrics, ...patch })
      if (
        next.currency === state.designMetrics.currency &&
        next.floorRate === state.designMetrics.floorRate &&
        next.wallRate === state.designMetrics.wallRate
      ) {
        return state
      }

      return { designMetrics: next, documentRevision: state.documentRevision + 1 }
    }),

  setUiMode: (mode) =>
    set((state) => {
      if (state.floorPlan.uiMode === mode) {
        return state
      }

      return {
        floorPlan: {
          ...state.floorPlan,
          uiMode: mode,
        },
      }
    }),

  setCanvasSettings: (patch) =>
    set((state) => {
      const nextCanvas = sanitizeCanvas({
        ...state.floorPlan.canvas,
        ...patch,
      })

      if (
        nextCanvas.width === state.floorPlan.canvas.width &&
        nextCanvas.depth === state.floorPlan.canvas.depth &&
        nextCanvas.pixelsPerMeter === state.floorPlan.canvas.pixelsPerMeter
      ) {
        return state
      }

      const nextRooms = state.floorPlan.rooms.map((room) => clampRoomToCanvas(room, nextCanvas))
      for (let index = 0; index < nextRooms.length; index += 1) {
        const message = validateRoomPlacement(
          nextRooms[index],
          nextRooms,
          nextCanvas,
          nextRooms[index].id,
        )

        if (message) {
          return {
            floorPlan: {
              ...state.floorPlan,
              constraintMessage:
                'Cannot apply canvas size because it would cause room overlap or out-of-bounds placement.',
            },
          }
        }
      }

      return {
        floorPlan: {
          ...state.floorPlan,
          canvas: nextCanvas,
          rooms: nextRooms,
          constraintMessage: null,
        },
        ...recordHistory(state, `canvas:${Object.keys(patch).sort().join(',')}`),
      }
    }),

  setSnapSettings: (patch) =>
    set((state) => {
      const nextEnabled = patch.enabled ?? state.floorPlan.snapEnabled
      const nextStep = clampFinite(
        patch.step ?? state.floorPlan.snapStep,
        state.floorPlan.snapStep,
        MIN_SNAP_STEP,
        MAX_SNAP_STEP,
      )

      if (
        nextEnabled === state.floorPlan.snapEnabled &&
        nextStep === state.floorPlan.snapStep
      ) {
        return state
      }

      return {
        floorPlan: {
          ...state.floorPlan,
          snapEnabled: nextEnabled,
          snapStep: nextStep,
        },
      }
    }),

  clearConstraintMessage: () =>
    set((state) => {
      if (!state.floorPlan.constraintMessage) {
        return state
      }

      return {
        floorPlan: {
          ...state.floorPlan,
          constraintMessage: null,
        },
      }
    }),

  createRoom: (room) => {
    const roomId = room.id ?? newRoomId()
    let canCreate = false
    set((state) => {
      if (!roomId || state.floorPlan.rooms.some((entry) => entry.id === roomId)) {
        return { floorPlan: { ...state.floorPlan, constraintMessage: 'Room ID must be unique.' } }
      }
      const step = effectiveSnapStep(state)
      const name = room.name ?? `Room ${state.floorPlan.rooms.length + 1}`
      const dimensions = sanitizeRoomDimensions(room, step)
      const requestedVertices = Array.isArray(room.vertices)
        ? normalizePolygon(room.vertices)
        : []
      const snappedVertices = requestedVertices.map(
        ([x, z]) => [roundToStep(x, step), roundToStep(z, step)] as Point2D,
      )
      const polygon =
        snappedVertices.length >= 3 && isSimplePolygon(snappedVertices)
          ? snappedVertices
          : null
      const polygonBounds = polygon ? getPolygonBounds(polygon) : null
      const roomBase: FloorPlanRoom = {
        id: roomId,
        name,
        x: roundGeometry(polygonBounds ? polygonBounds.x : roundToStep(toFinite(room.x, 0), step)),
        z: roundGeometry(polygonBounds ? polygonBounds.z : roundToStep(toFinite(room.z, 0), step)),
        width: roundGeometry(
          Math.max(0.05, polygonBounds ? polygonBounds.width : dimensions.width),
        ),
        depth: roundGeometry(
          Math.max(0.05, polygonBounds ? polygonBounds.depth : dimensions.depth),
        ),
        height: polygon
          ? clampFinite(room.height, 2.7, MIN_ROOM_HEIGHT, 1000)
          : dimensions.height,
        wallThickness: Math.max(room.wallThickness ?? 0.12, 0.05),
        vertices: polygon ?? rectPolygon(
          roundToStep(toFinite(room.x, 0), step),
          roundToStep(toFinite(room.z, 0), step),
          dimensions.width,
          dimensions.depth,
        ),
        doors: [],
        windows: [],
        type: isRoomType(room.type) ? room.type : DEFAULT_ROOM_TYPE,
        color: normalizeRoomColor(room.color),
        notes: typeof room.notes === 'string' ? room.notes.slice(0, 500) : '',
      }
      const candidateRoom: FloorPlanRoom = {
        ...roomBase,
        doors: (room.doors ?? []).map((door, index) => sanitizeDoor(roomBase, { ...door, id: door?.id ?? `door-${index}` })),
        windows: sanitizeRoomWindows(roomBase, room.windows),
      }

      const nextRoom = clampRoomToCanvas(candidateRoom, state.floorPlan.canvas)
      const placementIssue = validateRoomPlacement(
        nextRoom,
        state.floorPlan.rooms,
        state.floorPlan.canvas,
      )
      if (placementIssue) {
        return {
          floorPlan: {
            ...state.floorPlan,
            constraintMessage: placementIssue,
          },
        }
      }

      canCreate = true

      return {
        floorPlan: {
          ...state.floorPlan,
          rooms: [...state.floorPlan.rooms, nextRoom],
          selectedRoomId: roomId,
          constraintMessage: null,
        },
        ...recordHistory(state),
      }
    })

    return canCreate ? roomId : null
  },

  duplicateRoom: (roomId) => {
    const sourceRoom = get().floorPlan.rooms.find((room) => room.id === roomId)
    if (!sourceRoom) {
      return null
    }

    const copyRoomId = newRoomId()
    let created = false

    set((state) => {
      const candidates = [
        { x: sourceRoom.x + sourceRoom.width, z: sourceRoom.z },
        { x: sourceRoom.x, z: sourceRoom.z + sourceRoom.depth },
        { x: sourceRoom.x - sourceRoom.width, z: sourceRoom.z },
        { x: sourceRoom.x, z: sourceRoom.z - sourceRoom.depth },
      ]

      const placement = candidates.find(
        (candidate) =>
          !validateRoomPlacement(
            replaceRoomPosition(
              { ...sourceRoom, id: copyRoomId },
              candidate.x,
              candidate.z,
            ),
            state.floorPlan.rooms,
            state.floorPlan.canvas,
          ),
      )

      if (!placement) {
        return {
          floorPlan: {
            ...state.floorPlan,
            constraintMessage: `No free space beside ${sourceRoom.name}. Move the surrounding rooms first.`,
          },
        }
      }

      const existingNames = new Set(state.floorPlan.rooms.map((room) => room.name))
      let name = `${sourceRoom.name} copy`
      let suffix = 2
      while (existingNames.has(name)) {
        name = `${sourceRoom.name} copy ${suffix}`
        suffix += 1
      }

      const stamp = Date.now()
      const nextRoom: FloorPlanRoom = {
        ...replaceRoomPosition(sourceRoom, placement.x, placement.z),
        id: copyRoomId,
        name,
        doors: sourceRoom.doors.map((door, index) => ({
          ...door,
          id: `${door.wall}-door-${stamp}-${index}`,
        })),
        windows: sourceRoom.windows.map((window, index) => ({
          ...window,
          id: `${window.wall}-window-${stamp}-${index}`,
        })),
      }

      created = true

      return {
        floorPlan: {
          ...state.floorPlan,
          rooms: [...state.floorPlan.rooms, nextRoom],
          selectedRoomId: copyRoomId,
          constraintMessage: null,
        },
        ...recordHistory(state),
      }
    })

    return created ? copyRoomId : null
  },

  moveRoom: (roomId, nextX, nextZ) => {
    let moved = false
    set((state) => {
      const roomIndex = state.floorPlan.rooms.findIndex((room) => room.id === roomId)
      if (roomIndex < 0) {
        return state
      }

      const currentRoom = state.floorPlan.rooms[roomIndex]
      const step = effectiveSnapStep(state)
      const desiredX = roundToStep(toFinite(nextX, currentRoom.x), step)
      const desiredZ = roundToStep(toFinite(nextZ, currentRoom.z), step)

      // Dragging must never stop on a popup. If the exact target overlaps a
      // neighbour, slide along the free axis so the room settles flush against
      // it instead of being rejected mid-drag.
      const placeAt = (x: number, z: number) => {
        const candidate = clampRoomToCanvas(
          replaceRoomPosition(currentRoom, x, z),
          state.floorPlan.canvas,
        )
        const issue = validateRoomPlacement(
          candidate,
          state.floorPlan.rooms,
          state.floorPlan.canvas,
          roomId,
        )
        return issue ? null : candidate
      }

      const desired = placeAt(desiredX, desiredZ)
      const xOnly = placeAt(desiredX, currentRoom.z)
      const zOnly = placeAt(currentRoom.x, desiredZ)
      const nextRoom =
        desired ??
        [xOnly, zOnly]
          .filter((candidate): candidate is FloorPlanRoom => candidate !== null)
          .sort((a, b) => {
            const distanceA = Math.hypot(a.x - desiredX, a.z - desiredZ)
            const distanceB = Math.hypot(b.x - desiredX, b.z - desiredZ)
            return distanceA - distanceB
          })[0]

      if (!nextRoom) {
        // Fully boxed in: keep the room where it is without interrupting work.
        return state
      }

      moved = nextRoom.x !== currentRoom.x || nextRoom.z !== currentRoom.z
      if (!moved) {
        return state.floorPlan.constraintMessage
          ? { floorPlan: { ...state.floorPlan, constraintMessage: null } }
          : state
      }

      const nextRooms = [...state.floorPlan.rooms]
      nextRooms[roomIndex] = nextRoom

      return {
        floorPlan: {
          ...state.floorPlan,
          rooms: nextRooms,
          constraintMessage: null,
        },
        ...recordHistory(state, `move:${roomId}`),
      }
    })

    return moved
  },

  updateRoom: (roomId, patch) =>
    set((state) => {
      const roomIndex = state.floorPlan.rooms.findIndex((room) => room.id === roomId)
      if (roomIndex < 0) {
        return state
      }

      const currentRoom = state.floorPlan.rooms[roomIndex]
      const step = effectiveSnapStep(state)
      const merged = { ...currentRoom, ...patch }
      const sanitizeDimension = (value: number, fallback: number, minimum: number) =>
        Math.max(minimum, roundToStep(clampFinite(value, fallback, minimum, 1000), step))

      let vertices = getRoomPolygon(currentRoom)
      let originX = currentRoom.x
      let originZ = currentRoom.z
      let roomWidth = currentRoom.width
      let roomDepth = currentRoom.depth

      if ('vertices' in patch) {
        const candidate = Array.isArray(patch.vertices)
          ? normalizePolygon(patch.vertices)
          : []
        if (candidate.length < 3 || !isSimplePolygon(candidate)) {
          return {
            floorPlan: {
              ...state.floorPlan,
              constraintMessage: 'Room shape cannot cross itself. Adjust the corner you moved.',
            },
          }
        }
        const bounds = getPolygonBounds(candidate)
        vertices = candidate
        originX = roundGeometry(bounds.x)
        originZ = roundGeometry(bounds.z)
        roomWidth = roundGeometry(Math.max(0.05, bounds.width))
        roomDepth = roundGeometry(Math.max(0.05, bounds.depth))
      }

      if ('x' in patch || 'z' in patch) {
        const nextX =
          'x' in patch ? roundToStep(toFinite(merged.x, originX), step) : originX
        const nextZ =
          'z' in patch ? roundToStep(toFinite(merged.z, originZ), step) : originZ
        const dx = nextX - originX
        const dz = nextZ - originZ
        if (dx !== 0 || dz !== 0) {
          vertices = translatePolygon(vertices, dx, dz)
          originX = roundGeometry(originX + dx)
          originZ = roundGeometry(originZ + dz)
        }
      }

      const targetWidth =
        'width' in patch
          ? sanitizeDimension(merged.width, roomWidth, MIN_ROOM_WIDTH)
          : roomWidth
      const targetDepth =
        'depth' in patch
          ? sanitizeDimension(merged.depth, roomDepth, MIN_ROOM_DEPTH)
          : roomDepth

      if (targetWidth !== roomWidth || targetDepth !== roomDepth) {
        const scaleX = roomWidth > 0 ? targetWidth / roomWidth : 1
        const scaleZ = roomDepth > 0 ? targetDepth / roomDepth : 1
        vertices = normalizePolygon(
          scalePolygon(vertices, originX, originZ, scaleX, scaleZ),
        )
        if (vertices.length < 3 || !isSimplePolygon(vertices)) {
          return {
            floorPlan: {
              ...state.floorPlan,
              constraintMessage: 'Room shape cannot cross itself. Adjust the corner you moved.',
            },
          }
        }
        const bounds = getPolygonBounds(vertices)
        originX = roundGeometry(bounds.x)
        originZ = roundGeometry(bounds.z)
        roomWidth = roundGeometry(Math.max(0.05, bounds.width))
        roomDepth = roundGeometry(Math.max(0.05, bounds.depth))
      }

      const roomBase: FloorPlanRoom = {
        ...merged,
        x: originX,
        z: originZ,
        width: roomWidth,
        depth: roomDepth,
        height:
          'height' in patch
            ? clampFinite(merged.height, currentRoom.height, MIN_ROOM_HEIGHT, 1000)
            : currentRoom.height,
        wallThickness: Math.max(toFinite(merged.wallThickness, currentRoom.wallThickness), 0.05),
        vertices,
        doors: currentRoom.doors,
        windows: currentRoom.windows,
        type: isRoomType(merged.type) ? merged.type : currentRoom.type,
        color: normalizeRoomColor(merged.color),
        notes:
          typeof merged.notes === 'string'
            ? merged.notes.slice(0, 500)
            : currentRoom.notes,
      }
      const roomBeforeClamp: FloorPlanRoom = {
        ...roomBase,
        doors: currentRoom.doors.map((door) => sanitizeDoor(roomBase, door)),
        windows: currentRoom.windows.map((window) => sanitizeWindow(roomBase, window)),
      }

      const nextRoom = clampRoomToCanvas(roomBeforeClamp, state.floorPlan.canvas)
      const placementIssue = validateRoomPlacement(
        nextRoom,
        state.floorPlan.rooms,
        state.floorPlan.canvas,
        roomId,
      )
      if (placementIssue) {
        return {
          floorPlan: {
            ...state.floorPlan,
            constraintMessage: placementIssue,
          },
        }
      }

      const geometryChanged =
        nextRoom.x !== currentRoom.x ||
        nextRoom.z !== currentRoom.z ||
        nextRoom.width !== currentRoom.width ||
        nextRoom.depth !== currentRoom.depth ||
        nextRoom.height !== currentRoom.height ||
        !polygonsMatch(nextRoom.vertices, getRoomPolygon(currentRoom))

      if (geometryChanged) {
        const impactedFurniture = state.furniture.filter((item) => item.roomId === roomId)
        const outOfBoundsFurniture = impactedFurniture.find(
          (item) => !isFurnitureInsideRoom(item, nextRoom),
        )
        if (outOfBoundsFurniture) {
          return {
            floorPlan: {
              ...state.floorPlan,
              constraintMessage:
                `Resize blocked: ${outOfBoundsFurniture.type} would end up outside ${currentRoom.name}. Move furniture first.`,
            },
          }
        }
      }

      const unchanged =
        !geometryChanged &&
        nextRoom.name === currentRoom.name &&
        nextRoom.type === currentRoom.type &&
        nextRoom.color === currentRoom.color &&
        nextRoom.notes === currentRoom.notes &&
        nextRoom.wallThickness === currentRoom.wallThickness

      if (unchanged) {
        return state.floorPlan.constraintMessage
          ? { floorPlan: { ...state.floorPlan, constraintMessage: null } }
          : state
      }

      const nextRooms = [...state.floorPlan.rooms]
      nextRooms[roomIndex] = nextRoom

      return {
        floorPlan: {
          ...state.floorPlan,
          rooms: nextRooms,
          constraintMessage: null,
        },
        ...recordHistory(state, `room:${roomId}:${Object.keys(patch).sort().join(',')}`),
      }
    }),

  removeRoom: (roomId) =>
    set((state) => {
      const nextRooms = state.floorPlan.rooms.filter((room) => room.id !== roomId)
      if (nextRooms.length === state.floorPlan.rooms.length) {
        return state
      }

      const nextSelectedId =
        state.floorPlan.selectedRoomId === roomId
          ? (nextRooms[0]?.id ?? null)
          : state.floorPlan.selectedRoomId

      return {
        furniture: state.furniture.filter((item) => item.roomId !== roomId),
        floorPlan: {
          ...state.floorPlan,
          rooms: nextRooms,
          selectedRoomId: nextSelectedId,
          constraintMessage: null,
        },
        ...recordHistory(state),
      }
    }),

  selectRoom: (roomId) =>
    set((state) => {
      if (state.floorPlan.selectedRoomId === roomId) {
        return state
      }

      return {
        floorPlan: {
          ...state.floorPlan,
          selectedRoomId: roomId,
          constraintMessage: null,
        },
      }
    }),

  setSelectedRoomDimensions: (patch) => {
    const selectedRoomId = get().floorPlan.selectedRoomId
    if (!selectedRoomId) {
      return
    }

    get().updateRoom(selectedRoomId, patch)
  },

  upsertDoor: (roomId, door) =>
    set((state) => {
      const roomIndex = state.floorPlan.rooms.findIndex((room) => room.id === roomId)
      if (roomIndex < 0) {
        return state
      }

      const room = state.floorPlan.rooms[roomIndex]
      const sanitizedDoor = sanitizeDoor(room, door)
      const existingIndex = room.doors.findIndex((item) => item.id === sanitizedDoor.id)
      const doorOnWallIndex = room.doors.findIndex(
        (item) => item.wall === sanitizedDoor.wall && item.id !== sanitizedDoor.id,
      )

      const nextDoors = [...room.doors]
      if (existingIndex >= 0) {
        nextDoors[existingIndex] = sanitizedDoor
      } else if (doorOnWallIndex >= 0) {
        nextDoors[doorOnWallIndex] = sanitizedDoor
      } else {
        nextDoors.push(sanitizedDoor)
      }

      const nextRooms = [...state.floorPlan.rooms]
      nextRooms[roomIndex] = {
        ...room,
        doors: nextDoors,
      }

      return {
        floorPlan: {
          ...state.floorPlan,
          rooms: nextRooms,
          constraintMessage: null,
        },
        ...recordHistory(state, `door:${roomId}:upsert`),
      }
    }),

  removeDoor: (roomId, doorId) =>
    set((state) => {
      const roomIndex = state.floorPlan.rooms.findIndex((room) => room.id === roomId)
      if (roomIndex < 0) {
        return state
      }

      const room = state.floorPlan.rooms[roomIndex]
      const nextDoors = room.doors.filter((door) => door.id !== doorId)
      if (nextDoors.length === room.doors.length) {
        return state
      }

      const nextRooms = [...state.floorPlan.rooms]
      nextRooms[roomIndex] = {
        ...room,
        doors: nextDoors,
      }

      return {
        floorPlan: {
          ...state.floorPlan,
          rooms: nextRooms,
          constraintMessage: null,
        },
        ...recordHistory(state, `door:${roomId}:remove`),
      }
    }),

  upsertWindow: (roomId, window) =>
    set((state) => {
      const roomIndex = state.floorPlan.rooms.findIndex((room) => room.id === roomId)
      if (roomIndex < 0) {
        return state
      }

      const room = state.floorPlan.rooms[roomIndex]
      const sanitizedWindow = sanitizeWindow(room, window)
      const existingIndex = room.windows.findIndex((item) => item.id === sanitizedWindow.id)
      const nextWindows = [...room.windows]

      if (existingIndex >= 0) {
        nextWindows[existingIndex] = sanitizedWindow
      } else {
        nextWindows.push(sanitizedWindow)
      }

      const nextRooms = [...state.floorPlan.rooms]
      nextRooms[roomIndex] = {
        ...room,
        windows: nextWindows,
      }

      return {
        floorPlan: {
          ...state.floorPlan,
          rooms: nextRooms,
          constraintMessage: null,
        },
        ...recordHistory(state, `window:${roomId}:upsert`),
      }
    }),

  removeWindow: (roomId, windowId) =>
    set((state) => {
      const roomIndex = state.floorPlan.rooms.findIndex((room) => room.id === roomId)
      if (roomIndex < 0) {
        return state
      }

      const room = state.floorPlan.rooms[roomIndex]
      const nextWindows = room.windows.filter((window) => window.id !== windowId)
      if (nextWindows.length === room.windows.length) {
        return state
      }

      const nextRooms = [...state.floorPlan.rooms]
      nextRooms[roomIndex] = {
        ...room,
        windows: nextWindows,
      }

      return {
        floorPlan: {
          ...state.floorPlan,
          rooms: nextRooms,
          constraintMessage: null,
        },
        ...recordHistory(state, `window:${roomId}:remove`),
      }
    }),

  undo: () =>
    set((state) => {
      if (state.history.past.length === 0) {
        return state
      }

      const previous = state.history.past[state.history.past.length - 1]
      const current = captureDocument(state)

      return {
        ...restoreDocument(state, previous),
        history: {
          past: state.history.past.slice(0, -1),
          future: [...state.history.future, current].slice(-HISTORY_LIMIT),
          groupKey: null,
          groupAt: 0,
        },
        documentRevision: state.documentRevision + 1,
      }
    }),

  redo: () =>
    set((state) => {
      if (state.history.future.length === 0) {
        return state
      }

      const next = state.history.future[state.history.future.length - 1]
      const current = captureDocument(state)

      return {
        ...restoreDocument(state, next),
        history: {
          past: [...state.history.past, current].slice(-HISTORY_LIMIT),
          future: state.history.future.slice(0, -1),
          groupKey: null,
          groupAt: 0,
        },
        documentRevision: state.documentRevision + 1,
      }
    }),

  clearHistory: () =>
    set(() => ({
      history: createEmptyHistory(),
      documentRevision: 0,
      lastSavedRevision: 0,
    })),

  markSaved: (revision) =>
    set((state) => ({
      lastSavedRevision: Math.max(state.lastSavedRevision, revision),
    })),

  resetScene: () =>
    set((state) => ({
      ...createInitialSceneData(),
      selectedFurnitureId: null,
      ...recordHistory(state),
    })),
})

export const useSceneStore = create<SceneState>()(
  persist((set, get) => createInitialState(set, get), {
    name: 'roometry-scene',
    version: 12,
    storage: safeSceneStorage,
    partialize: (state) => ({
      walls: state.walls,
      floor: state.floor,
      ceiling: state.ceiling,
      furniture: state.furniture,
      importedModels: state.importedModels,
      cameraMode: state.cameraMode,
      firstPerson: state.firstPerson,
      sunlight: state.sunlight,
      lighting: state.lighting,
      designMetrics: state.designMetrics,
      // Explicit pick: persist only fields the current schema defines, so
      // legacy keys can never be written back by a save triggered during
      // hydration.
      floorPlan: {
        rooms: state.floorPlan.rooms,
        selectedRoomId: state.floorPlan.selectedRoomId,
        uiMode: state.floorPlan.uiMode,
        canvas: state.floorPlan.canvas,
        snapEnabled: state.floorPlan.snapEnabled,
        snapStep: state.floorPlan.snapStep,
        constraintMessage: state.floorPlan.constraintMessage,
      },
    }),
    merge: (persistedState, currentState) => ({
      ...currentState,
      ...sanitizeCachedScene(persistedState),
    }),
    migrate: (persistedState, version) => ({
      ...sanitizeCachedScene(persistedState, version),
      history: createEmptyHistory(),
      documentRevision: 0,
      lastSavedRevision: 0,
    }),
  }),
)

// The selected floor-plan room is the only source of truth for the 3D scene's
// dimensions. Consumers derive it here instead of keeping a mirrored copy in
// state; the returned room is the stored object, so its reference is stable
// until that room actually changes.
export const useActiveRoom = () =>
  useSceneStore((state) =>
    state.floorPlan.rooms.find((room) => room.id === state.floorPlan.selectedRoomId) ?? null,
  )
