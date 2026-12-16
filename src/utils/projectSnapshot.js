import {
  createInitialSceneData,
  isSafeImportedModelUrl,
  normalizeRoom,
  sanitizeDesignMetrics,
  sanitizeSunlight,
  useSceneStore,
} from '../store/useSceneStore'
import { isSimplePolygon, normalizePolygon } from './roomGeometry'
import { sanitizeMaterial } from './materialLibrary'
import { sanitizeFixtureLight, sanitizeLighting } from './lighting'

const record = (value) => value !== null && typeof value === 'object' &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
const invalid = (path, expected) => { throw new Error(`Invalid project snapshot: ${path} must be ${expected}.`) }
const string = (value, path) => typeof value === 'string' ? value : invalid(path, 'a string')
const number = (value, path) => typeof value === 'number' && Number.isFinite(value) ? value : invalid(path, 'a finite number')
const positive = (value, path) => number(value, path) > 0 ? value : invalid(path, 'positive')
const boolean = (value, path) => typeof value === 'boolean' ? value : invalid(path, 'a boolean')
const nullableString = (value, path) => value === null ? null : string(value, path)
const id = (value, path) => string(value, path).trim() ? value : invalid(path, 'a nonempty ID')
const oneOf = (values) => (value, path) => values.includes(value) ? value : invalid(path, values.join(' or '))
const vector = (value, path) => {
  if (!Array.isArray(value) || value.length !== 3) invalid(path, 'a three-number vector')
  return value.map((entry, index) => number(entry, `${path}[${index}]`))
}
const shape = (schema) => (value, path) => {
  if (!record(value)) invalid(path, 'an object')
  const result = {}
  for (const [key, validate] of Object.entries(schema)) {
    if (Object.hasOwn(value, key) && value[key] !== undefined) result[key] = validate(value[key], `${path}.${key}`)
  }
  return result
}
const list = (validate) => (value, path) => {
  if (!Array.isArray(value)) invalid(path, 'an array')
  return value.map((entry, index) => validate(entry, `${path}[${index}]`))
}
const uniqueIds = (items, path) => {
  const seen = new Set()
  for (const entry of items) {
    if (entry.id !== undefined && seen.has(entry.id)) invalid(`${path}.id`, 'unique')
    seen.add(entry.id)
  }
  return items
}
const materialSchema = {
  color: string, textureUrl: string, materialId: string,
  textureScale: number, textureRotation: number, roughness: number, metalness: number,
}
const material = shape(materialSchema)
const wall = shape({ ...materialSchema, visible: boolean })
const fixtureLight = shape({ enabled: boolean, intensity: number, temperature: number })
const openingSchema = {
  id, wall: oneOf(['north', 'south', 'east', 'west']),
  edgeIndex: (value, path) => Number.isInteger(value) && value >= 0 ? value : invalid(path, 'a nonnegative edge index'),
  offset: number, width: positive, height: positive,
}
const vertices = (value, path) => {
  const points = list((point, pointPath) => {
    if (Array.isArray(point)) {
      if (point.length !== 2) invalid(pointPath, 'an [x,z] pair')
      return point.map((coordinate) => number(coordinate, pointPath))
    }
    if (!record(point)) invalid(pointPath, 'an [x,z] pair or {x,z}')
    return [number(point.x, `${pointPath}.x`), number(point.z, `${pointPath}.z`)]
  })(value, path)
  if (points.length < 3 || !isSimplePolygon(normalizePolygon(points))) invalid(path, 'a simple polygon with at least three corners')
  return points
}
const room = shape({
  id, name: string, x: number, z: number, width: positive, depth: positive,
  height: positive, wallThickness: positive, vertices,
  doors: list(shape(openingSchema)), windows: list(shape({ ...openingSchema, sill: number })),
  type: string, color: nullableString, notes: string,
})
const model = (value, path) => {
  const result = shape({ id, name: string, url: string, size: number })(value, path)
  id(result.id, `${path}.id`)
  string(result.name, `${path}.name`)
  if (!isSafeImportedModelUrl(result.url)) invalid(`${path}.url`, 'the bundled sample path or a GLB base64 data URL (external model URLs are not allowed)')
  if (result.size !== undefined && result.size < 0) invalid(`${path}.size`, 'nonnegative')
  return result
}
const furniture = (value, path) => {
  const result = shape({
    id, type: string, roomId: nullableString, position: vector, rotation: vector, scale: vector,
    color: string, material, modelId: id, catalogId: id, light: fixtureLight, label: string,
  })(value, path)
  id(result.id, `${path}.id`)
  string(result.type, `${path}.type`)
  for (const key of ['position', 'rotation', 'scale']) vector(result[key], `${path}.${key}`)
  if (result.scale.some((entry) => entry <= 0)) invalid(`${path}.scale`, 'positive')
  return result
}
const cameraPreset = shape({ position: vector, target: vector, fov: positive })
const snapshotShape = shape({
  walls: shape({ north: wall, south: wall, east: wall, west: wall }),
  floor: material, ceiling: material,
  furniture: list(furniture), importedModels: list(model),
  cameraMode: oneOf(['orbit', 'top', 'firstPerson']),
  cameraPresets: shape({ orbit: cameraPreset, top: cameraPreset, firstPerson: cameraPreset }),
  firstPerson: shape({ moveSpeed: positive, sprintMultiplier: positive, jumpVelocity: number, lookSensitivity: positive, headBobIntensity: number, headBobFrequency: positive, crouchHeight: positive }),
  sunlight: shape({ enabled: boolean, latitude: number, date: string, timeMinutes: number, animate: boolean }),
  lighting: shape({ enabled: boolean, exposure: number, toneMapping: oneOf(['aces', 'agx', 'neutral']), daylightIntensity: number, daylightColor: string }),
  designMetrics: shape({ currency: string, floorRate: number, wallRate: number }),
  floorPlan: shape({
    rooms: list(room), selectedRoomId: nullableString, uiMode: oneOf(['draw', 'visualize']),
    canvas: shape({ width: positive, depth: positive, pixelsPerMeter: positive }),
    snapEnabled: boolean, snapStep: positive, constraintMessage: nullableString,
  }),
})

// Pure converters: validate known fields, detach their data, and preserve legacy
// partial snapshots. Defaults/normalization happen only at the apply boundary.
export const decodeProjectSnapshot = (snapshot) => {
  const result = snapshotShape(snapshot, 'snapshot')
  uniqueIds(result.floorPlan?.rooms ?? [], 'floorPlan.rooms')
  uniqueIds(result.furniture ?? [], 'furniture')
  uniqueIds(result.importedModels ?? [], 'importedModels')
  const modelIds = new Set((result.importedModels ?? []).map((entry) => entry.id))
  for (const item of result.furniture ?? []) {
    if (item.modelId && !modelIds.has(item.modelId)) invalid(`furniture.${item.id}.modelId`, 'a reference to an included imported model')
  }
  return result
}

export const encodeProjectSnapshot = (snapshot) => {
  const result = decodeProjectSnapshot(snapshot)
  for (const entry of result.floorPlan?.rooms ?? []) {
    if (entry.vertices) entry.vertices = entry.vertices.map(([x, z]) => ({ x, z }))
  }
  return result
}

const replacementData = (snapshot) => {
  const incoming = decodeProjectSnapshot(snapshot)
  const defaults = createInitialSceneData()
  const plan = incoming.floorPlan ?? {}
  const rooms = (plan.rooms ?? []).map(normalizeRoom)
  const selectedRoomId = rooms.find((entry) => entry.id === plan.selectedRoomId)?.id ?? rooms[0]?.id ?? null
  const walls = {}
  const presets = {}
  for (const key of Object.keys(defaults.walls)) {
    const merged = { ...defaults.walls[key], ...incoming.walls?.[key] }
    walls[key] = { ...sanitizeMaterial(merged, defaults.walls[key]), visible: merged.visible }
  }
  for (const key of Object.keys(defaults.cameraPresets)) presets[key] = { ...defaults.cameraPresets[key], ...incoming.cameraPresets?.[key] }
  const furniture = (incoming.furniture ?? []).map((item) => {
    const next = { ...item, roomId: item.roomId === undefined ? selectedRoomId : item.roomId }
    if (item.material) next.material = sanitizeMaterial(item.material, defaults.floor)
    if (item.light) next.light = sanitizeFixtureLight(item.light)
    return next
  })
  return {
    ...defaults,
    walls,
    floor: sanitizeMaterial(incoming.floor, defaults.floor),
    ceiling: sanitizeMaterial(incoming.ceiling, defaults.ceiling),
    furniture,
    importedModels: incoming.importedModels ?? [],
    cameraMode: incoming.cameraMode ?? defaults.cameraMode,
    cameraPresets: presets,
    firstPerson: { ...defaults.firstPerson, ...incoming.firstPerson },
    sunlight: sanitizeSunlight({ ...defaults.sunlight, ...incoming.sunlight }),
    lighting: sanitizeLighting({ ...defaults.lighting, ...incoming.lighting }),
    designMetrics: sanitizeDesignMetrics({ ...defaults.designMetrics, ...incoming.designMetrics }),
    floorPlan: {
      ...defaults.floorPlan, ...plan, rooms, selectedRoomId,
      canvas: { ...defaults.floorPlan.canvas, ...plan.canvas },
      constraintMessage: null,
    },
  }
}

export const createProjectSnapshot = (state) => {
  // Explicit schema projection strips actions, history, selection/placement
  // transients and undefined texture fields; converters clone every array/map.
  const data = replacementData(state)
  delete data.furniturePlacement
  return JSON.parse(JSON.stringify(data))
}

export const applyProjectSnapshot = (snapshot) => {
  if (snapshot === null || typeof snapshot !== 'object') return false
  // Prepare everything before the one store write. Validation failure cannot
  // leave a half-loaded design or consume the user's undo history.
  const data = replacementData(snapshot)
  useSceneStore.setState({
    ...data,
    selectedFurnitureId: null,
    history: { past: [], future: [], groupKey: null, groupAt: 0 },
    documentRevision: 0,
    lastSavedRevision: 0,
  })
  return true
}
