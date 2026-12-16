// 3D scene canvas with controls and placement UI.
import { Canvas, useThree } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ACESFilmicToneMapping, AgXToneMapping, NeutralToneMapping } from 'three'
import Room from '@scenes/Room'
import { DEFAULT_ROOM_DIMENSIONS, getRoomPolygon, useSceneStore } from '@store/useSceneStore'
import { useAssetCatalog } from '@hooks/useAssetCatalog'
import { getCatalogDefinition, getFixturePlacementHeight } from '@utils/lighting'
import { buildRoomEdges } from '@utils/roomOpenings'
import {
  clampFootprintToPolygon,
  getFootprintCorners,
  getPolygonBounds,
  isAxisAlignedRectangle,
  isFootprintInsidePolygon,
  polygonsOverlap,
  translatePolygon,
} from '@utils/roomGeometry'
import { getSunPosition } from '@utils/sunPosition'
import CameraSync from './3d/CameraSync'
import FirstPersonController from './3d/FirstPersonController'
import SunLight from './3d/SunLight'

// The lighting rig is code-split and only requested while lighting mode is on.
const LightingRig = lazy(() => import('./3d/LightingRig.jsx'))

const TONE_MAPPING_CONSTANTS = {
  aces: ACESFilmicToneMapping,
  agx: AgXToneMapping,
  neutral: NeutralToneMapping,
}

function applyToneMapping(renderer, scene, lighting) {
  const enabled = Boolean(lighting?.enabled)
  renderer.toneMapping = enabled
    ? TONE_MAPPING_CONSTANTS[lighting.toneMapping] ?? ACESFilmicToneMapping
    : ACESFilmicToneMapping
  renderer.toneMappingExposure = enabled && Number.isFinite(lighting.exposure) ? lighting.exposure : 1
  scene.traverse((object) => {
    const material = object.material
    const list = Array.isArray(material) ? material : material ? [material] : []
    for (const entry of list) {
      if (entry) entry.needsUpdate = true
    }
  })
}

function ToneMappingSync() {
  const lighting = useSceneStore((state) => state.lighting)
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  useEffect(() => {
    applyToneMapping(gl, scene, lighting)
  }, [gl, scene, lighting])
  return null
}

// Nearest wall edge snap for sconces: sits just inside the wall face and faces
// the room (local +Z points along the inward normal).
function getWallSnap(polygon, point, wallThickness, scale) {
  const edges = buildRoomEdges(polygon)
  let best = null
  for (const edge of edges) {
    if (edge.length < 1e-6) continue
    const px = point[0] - edge.start[0]
    const pz = point[1] - edge.start[1]
    const along = Math.max(0, Math.min(edge.length, px * edge.ux + pz * edge.uz))
    const sx = edge.start[0] + edge.ux * along
    const sz = edge.start[1] + edge.uz * along
    const distance = Math.hypot(point[0] - sx, point[1] - sz)
    if (!best || distance < best.distance) best = { edge, sx, sz, distance }
  }
  if (!best) return null
  const thickness = Number.isFinite(wallThickness)
    ? Math.min(0.4, Math.max(0.06, wallThickness))
    : 0.12
  const depth = Number.isFinite(scale?.[2]) && scale[2] > 0 ? scale[2] : 0.2
  const offset = thickness / 2 + depth * 0.25
  return {
    x: best.sx + best.edge.nx * offset,
    z: best.sz + best.edge.nz * offset,
    yaw: Math.atan2(best.edge.nx, best.edge.nz),
  }
}

const FALLBACK_ROOM = {
  id: 'default-room',
  name: 'Room',
  x: -DEFAULT_ROOM_DIMENSIONS.width / 2,
  z: -DEFAULT_ROOM_DIMENSIONS.depth / 2,
  width: DEFAULT_ROOM_DIMENSIONS.width,
  depth: DEFAULT_ROOM_DIMENSIONS.depth,
  height: DEFAULT_ROOM_DIMENSIONS.height,
  wallThickness: 0.12,
  doors: [],
  windows: [],
  type: 'living',
  color: null,
  notes: '',
}

export default function Canvas3D({ cameraMode, preset, onFirstPersonLockChange }) {
  const furniture = useSceneStore((state) => state.furniture)
  const addFurniture = useSceneStore((state) => state.addFurniture)
  const updateFurniture = useSceneStore((state) => state.updateFurniture)
  const selectFurniture = useSceneStore((state) => state.selectFurniture)
  const furniturePlacement = useSceneStore((state) => state.furniturePlacement)
  const setFurniturePlacement = useSceneStore((state) => state.setFurniturePlacement)
  const firstPerson = useSceneStore((state) => state.firstPerson)
  const sunlight = useSceneStore((state) => state.sunlight)
  const lighting = useSceneStore((state) => state.lighting)
  const floorPlan = useSceneStore((state) => state.floorPlan)
  const [nearbyFurnitureId, setNearbyFurnitureId] = useState(null)
  const [grabbedFurnitureId, setGrabbedFurnitureId] = useState(null)
  const [ghostPosition, setGhostPosition] = useState(null)
  const [ghostYaw, setGhostYaw] = useState(null)
  const [movingFurnitureId, setMovingFurnitureId] = useState(null)
  const [guideLines, setGuideLines] = useState({ x: null, z: null })
  const [contextLost, setContextLost] = useState(false)
  const [canvasKey, setCanvasKey] = useState(0)
  const [rendererReady, setRendererReady] = useState(false)
  const [lightingStatus, setLightingStatus] = useState({ ready: false, fixtureLights: 0, shadowLights: 0 })
  const contextCleanupRef = useRef(null)
  const pendingPointRef = useRef(null)

  const handleLightingStatus = useCallback((status) => {
    setLightingStatus((current) => (
      current.ready === status.ready
      && current.fixtureLights === status.fixtureLights
      && current.shadowLights === status.shadowLights
        ? current
        : status
    ))
  }, [])

  useEffect(() => () => {
    contextCleanupRef.current?.()
  }, [])

  const handleCanvasCreated = useCallback(({ gl }) => {
    const canvas = gl.domElement
    setRendererReady(true)
    const handleContextLost = (event) => {
      event.preventDefault()
      setRendererReady(false)
      setContextLost(true)
    }
    const handleContextRestored = () => {
      setContextLost(false)
      setCanvasKey((key) => key + 1)
    }

    contextCleanupRef.current?.()
    canvas.addEventListener('webglcontextlost', handleContextLost)
    canvas.addEventListener('webglcontextrestored', handleContextRestored)
    contextCleanupRef.current = () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      canvas.removeEventListener('webglcontextrestored', handleContextRestored)
    }
  }, [])

  const retry3D = () => {
    setContextLost(false)
    setRendererReady(false)
    setCanvasKey((key) => key + 1)
  }

  const selectedRoom = floorPlan.rooms.find((roomItem) => roomItem.id === floorPlan.selectedRoomId) ?? null
  // The selected room is translated to the origin so first-person movement and
  // furniture placement keep using room-local coordinates.
  const sceneRoom = selectedRoom ?? FALLBACK_ROOM
  const sceneRooms = floorPlan.rooms.length ? floorPlan.rooms : [FALLBACK_ROOM]
  const sceneOffset = useMemo(
    () => [-sceneRoom.x - sceneRoom.width / 2, 0, -sceneRoom.z - sceneRoom.depth / 2],
    [sceneRoom.x, sceneRoom.width, sceneRoom.z, sceneRoom.depth],
  )
  // R3F reports `event.point` in world space. The active room's local origin
  // sits at sceneOffset + the room centre that Room adds; normally that is
  // exactly [0, 0], but deriving it keeps the conversion correct if either
  // translation changes. Subtracting sceneOffset alone double-counted the room
  // centre, so furniture landed away from the cursor whenever the selected
  // room was not centred on the canvas.
  const activeRoomOrigin = useMemo(
    () => [
      sceneOffset[0] + sceneRoom.x + sceneRoom.width / 2,
      sceneOffset[2] + sceneRoom.z + sceneRoom.depth / 2,
    ],
    [sceneOffset, sceneRoom.x, sceneRoom.width, sceneRoom.z, sceneRoom.depth],
  )
  const focusCenterX = sceneRoom.x + sceneRoom.width / 2
  const focusCenterZ = sceneRoom.z + sceneRoom.depth / 2
  const planRadius = sceneRooms.reduce((max, item) => {
    const dx = Math.max(Math.abs(item.x - focusCenterX), Math.abs(item.x + item.width - focusCenterX))
    const dz = Math.max(Math.abs(item.z - focusCenterZ), Math.abs(item.z + item.depth - focusCenterZ))
    return Math.max(max, Math.hypot(dx, dz))
  }, Math.hypot(sceneRoom.width, sceneRoom.depth) / 2)
  const sunInfo = useMemo(() => getSunPosition(sunlight), [sunlight])
  const daylight = sunlight.enabled && sunInfo.elevationDeg > 0
  const room = sceneRoom
  const placementPolygon = useMemo(() => {
    const polygon = getRoomPolygon(sceneRoom)
    const bounds = getPolygonBounds(polygon)
    return {
      rectangular: isAxisAlignedRectangle(polygon),
      polygon: translatePolygon(polygon, -bounds.centerX, -bounds.centerZ),
    }
  }, [sceneRoom])
  const selectedDoors = selectedRoom?.doors ?? []
  const placementTemplate =
    furniturePlacement && furniturePlacement.roomId === selectedRoom?.id ? furniturePlacement : null
  const selectedRoomFurniture = useMemo(
    () => furniture.filter((item) => item.roomId === selectedRoom?.id),
    [furniture, selectedRoom?.id],
  )
  const placementCatalogId = placementTemplate?.catalogId ?? null
  const { items: placementCatalog, loading: placementCatalogLoading } = useAssetCatalog(
    'furniture',
    Boolean(placementCatalogId),
  )
  const placementDefinition = useMemo(
    () => (placementCatalogId ? getCatalogDefinition(placementTemplate, placementCatalog) : null),
    [placementTemplate, placementCatalog, placementCatalogId],
  )
  const placementCatalogWaiting = Boolean(placementCatalogId) && placementCatalogLoading
  const placementMount = placementDefinition?.light?.mount ?? null
  const minDistance = Math.max(4, Math.max(room.width, room.depth) * 0.5)
  const maxDistance = Math.max(12, planRadius * 2.6)
  const useFirstPerson = cameraMode === 'firstPerson'
  const resolvedCameraMode = cameraMode

  useEffect(() => {
    if (!placementTemplate) {
      return
    }

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setFurniturePlacement(null)
        setMovingFurnitureId(null)
        setGhostPosition(null)
        setGhostYaw(null)
        pendingPointRef.current = null
        return
      }

      if (event.key.toLowerCase() === 'g') {
        setFurniturePlacement({
          ...placementTemplate,
          snapToGrid: !placementTemplate.snapToGrid,
        })
        return
      }

      if (event.key.toLowerCase() === 'q') {
        setFurniturePlacement({
          ...placementTemplate,
          rotationY: (placementTemplate.rotationY ?? 0) - 0.2,
        })
      }

      if (event.key.toLowerCase() === 'e') {
        setFurniturePlacement({
          ...placementTemplate,
          rotationY: (placementTemplate.rotationY ?? 0) + 0.2,
        })
      }
    }

    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [placementTemplate, setFurniturePlacement])

  useEffect(() => {
    if (!useFirstPerson) {
      return
    }

    const onKeyDown = (event) => {
      if (event.key.toLowerCase() !== 'f') {
        return
      }

      if (!nearbyFurnitureId) {
        return
      }

      const item = selectedRoomFurniture.find((entry) => entry.id === nearbyFurnitureId)
      if (!item) {
        return
      }

      event.preventDefault()
      setFurniturePlacement({
        type: item.type,
        roomId: item.roomId,
        scale: item.scale,
        rotationY: item.rotation?.[1] ?? 0,
        snapToGrid: placementTemplate?.snapToGrid ?? true,
        material: item.material,
        modelId: item.modelId,
        catalogId: item.catalogId,
        light: item.light ? { ...item.light } : undefined,
        label: item.label,
      })
      setMovingFurnitureId(item.id)
      setGhostPosition(item.position)
      setGhostYaw(null)
      pendingPointRef.current = null
      setGuideLines({ x: null, z: null })
      setGrabbedFurnitureId(null)
    }

    window.addEventListener('keydown', onKeyDown)

    return () => window.removeEventListener('keydown', onKeyDown)
  }, [nearbyFurnitureId, placementTemplate?.snapToGrid, selectedRoomFurniture, setFurniturePlacement, useFirstPerson])

  const placementYawAt = useCallback((position) => {
    const scale = placementTemplate?.scale
    if (placementMount === 'wall' && scale) {
      const snap = getWallSnap(
        placementPolygon.polygon,
        [position[0], position[2]],
        sceneRoom.wallThickness ?? 0.12,
        scale,
      )
      if (snap) return snap.yaw
    }
    return placementTemplate?.rotationY ?? 0
  }, [placementMount, placementPolygon.polygon, placementTemplate, sceneRoom.wallThickness])

  // Highest furniture top surface beneath a local point, used to seat table lamps.
  const findSupportHeight = useCallback((x, z, excludeId) => {
    let support = 0
    for (const item of selectedRoomFurniture) {
      if (item.id === excludeId || !item.scale || item.scale.length !== 3) continue
      const yaw = item.rotation?.[1] ?? 0
      const dx = x - item.position[0]
      const dz = z - item.position[2]
      const cos = Math.cos(yaw)
      const sin = Math.sin(yaw)
      const localX = dx * cos - dz * sin
      const localZ = dx * sin + dz * cos
      if (Math.abs(localX) > item.scale[0] / 2 + 1e-4 || Math.abs(localZ) > item.scale[2] / 2 + 1e-4) continue
      const top = item.position[1] + item.scale[1] / 2
      if (top > 0.05 && top <= room.height - 0.02) support = Math.max(support, top)
    }
    return support
  }, [room.height, selectedRoomFurniture])

  const isPlacementBlocked = useCallback((position) => {
    const scale = placementTemplate?.scale
    const yaw = placementTemplate?.rotationY ?? 0
    if (!position || !scale || scale.length !== 3 ||
        !position.every(Number.isFinite) || !scale.every((value) => Number.isFinite(value) && value > 0) || !Number.isFinite(yaw)) {
      return true
    }
    const effectiveYaw = placementMount === 'wall' ? placementYawAt(position) : yaw
    if (!Number.isFinite(effectiveYaw)) {
      return true
    }
    if (!isFootprintInsidePolygon([position[0], position[2]], scale[0] / 2, scale[2] / 2, effectiveYaw, placementPolygon.polygon)) {
      return true
    }
    if (placementMount === 'ceiling' || placementMount === 'wall') {
      return false
    }
    const footprint = getFootprintCorners(position[0], position[2], scale[0] / 2, scale[2] / 2, effectiveYaw)
    return selectedRoomFurniture.some((item) => {
      if (item.id === movingFurnitureId) return false
      if (placementMount === 'surface') {
        const itemYaw = item.rotation?.[1] ?? 0
        const dx = position[0] - item.position[0]
        const dz = position[2] - item.position[2]
        const cos = Math.cos(itemYaw)
        const sin = Math.sin(itemYaw)
        const localX = dx * cos - dz * sin
        const localZ = dx * sin + dz * cos
        const onTop = Math.abs(localX) <= item.scale[0] / 2 + 1e-4
          && Math.abs(localZ) <= item.scale[2] / 2 + 1e-4
          && item.position[1] + item.scale[1] / 2 <= position[1] - scale[1] / 2 + 0.02
        if (onTop) return false
      }
      return polygonsOverlap(
        footprint,
        getFootprintCorners(item.position[0], item.position[2], item.scale[0] / 2, item.scale[2] / 2, item.rotation?.[1] ?? 0),
      )
    })
  }, [movingFurnitureId, placementMount, placementPolygon, placementTemplate, placementYawAt, selectedRoomFurniture])

  // Derived rather than latched on pointer movement: Q/E, size changes, room
  // edits and other furniture updates must all revalidate the displayed ghost.
  const ghostBlocked = Boolean(placementTemplate && ghostPosition && isPlacementBlocked(ghostPosition))

  const handleFurniturePointerDown = (furnitureId) => {
    const item = selectedRoomFurniture.find((entry) => entry.id === furnitureId)
    if (!item) {
      return
    }

    selectFurniture(furnitureId)

    setFurniturePlacement({
      type: item.type,
      roomId: item.roomId,
      scale: item.scale,
      rotationY: item.rotation?.[1] ?? 0,
      snapToGrid: true,
      material: item.material,
      modelId: item.modelId,
      catalogId: item.catalogId,
      light: item.light ? { ...item.light } : undefined,
      label: item.label,
    })
    setMovingFurnitureId(furnitureId)
    setGhostPosition(item.position)
    setGhostYaw(null)
    pendingPointRef.current = null
    setGuideLines({ x: null, z: null })

    if (!useFirstPerson) {
      return
    }

    if (nearbyFurnitureId !== furnitureId) {
      return
    }

    setGrabbedFurnitureId((current) => (current === furnitureId ? null : furnitureId))
  }

  const clampPlacementPoint = useCallback(
    (point) => {
      if (!placementTemplate) {
        return null
      }

      const scale = placementTemplate.scale
      const yaw = placementTemplate.rotationY ?? 0
      if (!scale || scale.length !== 3 || !scale.every((value) => Number.isFinite(value) && value > 0) ||
          !Number.isFinite(yaw) || !Number.isFinite(point.x) || !Number.isFinite(point.z)) return null
      const [halfX, halfY, halfZ] = scale.map((value) => value / 2)
      if (placementMount === 'wall') {
        const snap = getWallSnap(
          placementPolygon.polygon,
          [point.x, point.z],
          sceneRoom.wallThickness ?? 0.12,
          scale,
        )
        if (!snap) return null
        return {
          position: [
            snap.x,
            getFixturePlacementHeight(placementDefinition, room.height, scale, 0),
            snap.z,
          ],
          guideX: null,
          guideZ: null,
          yaw: snap.yaw,
        }
      }
      const rotatedX = Math.abs(Math.cos(yaw)) * halfX + Math.abs(Math.sin(yaw)) * halfZ
      const rotatedZ = Math.abs(Math.sin(yaw)) * halfX + Math.abs(Math.cos(yaw)) * halfZ

      const snapStep = placementTemplate.snapToGrid
        ? Math.max(0.05, floorPlan.snapStep || 0.25)
        : 0

      let rawX = point.x
      let rawZ = point.z

      if (snapStep) {
        rawX = Math.round(rawX / snapStep) * snapStep
        rawZ = Math.round(rawZ / snapStep) * snapStep
      }

      const alignThreshold = 0.35
      let guideX = null
      let guideZ = null

      const centerX = 0
      const centerZ = 0
      const leftX = -room.width / 2 + rotatedX
      const rightX = room.width / 2 - rotatedX
      const topZ = -room.depth / 2 + rotatedZ
      const bottomZ = room.depth / 2 - rotatedZ

      if (Math.abs(rawX - centerX) <= alignThreshold) {
        rawX = centerX
        guideX = centerX
      } else if (Math.abs(rawX - leftX) <= alignThreshold) {
        rawX = leftX
        guideX = leftX
      } else if (Math.abs(rawX - rightX) <= alignThreshold) {
        rawX = rightX
        guideX = rightX
      }

      if (Math.abs(rawZ - centerZ) <= alignThreshold) {
        rawZ = centerZ
        guideZ = centerZ
      } else if (Math.abs(rawZ - topZ) <= alignThreshold) {
        rawZ = topZ
        guideZ = topZ
      } else if (Math.abs(rawZ - bottomZ) <= alignThreshold) {
        rawZ = bottomZ
        guideZ = bottomZ
      }

      // Even rectangles go through the yaw-aware polygon clamp. The clamp can
      // return a fallback when no footprint fits; isPlacementBlocked rechecks it.
      const [clampedX, clampedZ] = clampFootprintToPolygon(
        [rawX, rawZ], halfX, halfZ, yaw, placementPolygon.polygon,
      )
      let mountY = halfY
      if (placementDefinition?.light) {
        const support = placementMount === 'surface'
          ? findSupportHeight(clampedX, clampedZ, movingFurnitureId)
          : 0
        mountY = getFixturePlacementHeight(placementDefinition, room.height, scale, support)
      }
      return {
        position: [clampedX, mountY, clampedZ],
        guideX: placementPolygon.rectangular && clampedX === rawX ? guideX : null,
        guideZ: placementPolygon.rectangular && clampedZ === rawZ ? guideZ : null,
      }
    },
    [
      findSupportHeight,
      floorPlan.snapStep,
      movingFurnitureId,
      placementDefinition,
      placementMount,
      placementPolygon,
      placementTemplate,
      room.depth,
      room.height,
      room.width,
      sceneRoom.wallThickness,
    ],
  )

  const applyPlacementPoint = useCallback((point) => {
    const next = clampPlacementPoint(point)
    if (!next) return
    setGhostPosition(next.position)
    setGhostYaw(next.yaw ?? null)
    setGuideLines({ x: next.guideX, z: next.guideZ })
  }, [clampPlacementPoint])

  const handleFloorPointerMove = useCallback(
    (event) => {
      if (!placementTemplate) {
        pendingPointRef.current = null
        if (ghostPosition) {
          setGhostPosition(null)
        }
        setGhostYaw(null)
        return
      }

      const point = {
        x: event.point.x - activeRoomOrigin[0],
        z: event.point.z - activeRoomOrigin[1],
      }
      // Wait for the catalog definition before showing the ghost so mount
      // heights and wall snapping do not flash in at floor level first.
      if (placementCatalogWaiting) {
        pendingPointRef.current = point
        return
      }
      pendingPointRef.current = null
      applyPlacementPoint(point)
    },
    [activeRoomOrigin, applyPlacementPoint, ghostPosition, placementCatalogWaiting, placementTemplate],
  )

  useEffect(() => {
    if (!placementTemplate) {
      pendingPointRef.current = null
      return
    }
    if (placementCatalogWaiting || !pendingPointRef.current) {
      return
    }
    const point = pendingPointRef.current
    pendingPointRef.current = null
    applyPlacementPoint(point)
  }, [applyPlacementPoint, placementCatalogWaiting, placementTemplate])

  const commitPlacement = useCallback(
    (position) => {
      if (!placementTemplate || !position || isPlacementBlocked(position)) {
        return false
      }

      const rotationY = placementYawAt(position)
      if (movingFurnitureId) {
        updateFurniture(movingFurnitureId, {
          position,
          rotation: [0, rotationY, 0],
        })
        setMovingFurnitureId(null)
      } else {
        addFurniture({
          id: `furniture-${Date.now()}`,
          type: placementTemplate.type,
          roomId: placementTemplate.roomId,
          position,
          rotation: [0, rotationY, 0],
          scale: placementTemplate.scale,
          material: placementTemplate.material,
          modelId: placementTemplate.modelId,
          catalogId: placementTemplate.catalogId,
          light: placementTemplate.light ? { ...placementTemplate.light } : undefined,
          label: placementTemplate.label,
        })
      }
      setGuideLines({ x: null, z: null })
      setGhostPosition(null)
      setGhostYaw(null)
      pendingPointRef.current = null
      return true
    },
    [addFurniture, isPlacementBlocked, movingFurnitureId, placementTemplate, placementYawAt, updateFurniture],
  )

  const handleFloorPointerDown = useCallback(
    (event) => {
      if (!placementTemplate || !ghostPosition) {
        return
      }

      event.stopPropagation()
      commitPlacement(ghostPosition)
    },
    [commitPlacement, ghostPosition, placementTemplate],
  )

  // Keyboard path: with a template chosen, Enter (or Space) drops it at the
  // room centre, or at the ghost position when one is already on screen.
  // Q/E still rotate it, so the whole place-rotate loop works without a mouse.
  useEffect(() => {
    if (!placementTemplate) {
      return undefined
    }

    const onKeyDown = (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') {
        return
      }

      const target = event.target
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return
      }

      const next = ghostPosition ? { position: ghostPosition } : clampPlacementPoint({ x: 0, z: 0 })
      if (next?.position && commitPlacement(next.position)) {
        event.preventDefault()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [clampPlacementPoint, commitPlacement, ghostPosition, placementTemplate])

  const lightingOn = Boolean(lighting?.enabled)
  const ghostRotationY = placementMount === 'wall' && ghostYaw !== null
    ? ghostYaw
    : (placementTemplate?.rotationY ?? 0)
  const canvasBackground = lightingOn ? '#0c1017' : '#d4cfc8'

  return (
    <div
      className="editor-canvas-stage"
      data-renderer-ready={rendererReady ? 'true' : 'false'}
      data-scene-rooms={floorPlan.rooms.length}
      data-scene-focus={selectedRoom?.id ?? 'none'}
      data-sunlight={sunlight.enabled ? 'on' : 'off'}
      data-sun-elevation={sunInfo.elevationDeg.toFixed(1)}
      data-sun-time={String(sunlight.timeMinutes)}
      data-lighting={lightingOn ? 'on' : 'off'}
      data-lighting-ready={lightingOn && lightingStatus.ready ? 'true' : 'false'}
      data-fixture-lights={String(lightingOn ? lightingStatus.fixtureLights : 0)}
      data-shadow-lights={String(lightingOn ? lightingStatus.shadowLights : 0)}
    >
      <Canvas
        key={canvasKey}
        shadows
        camera={{ position: preset.position, fov: preset.fov }}
        dpr={[1, 2]}
        onCreated={handleCanvasCreated}
      >
      <CameraSync preset={preset} />
      <ToneMappingSync />
      <color attach="background" args={[canvasBackground]} />
      <fog
        attach="fog"
        args={[canvasBackground, Math.max(10, planRadius * 1.2), Math.max(36, planRadius * 3.4)]}
      />
      {lightingOn ? (
        <>
          <Suspense fallback={null}>
            <LightingRig
              furniture={furniture}
              sceneRooms={sceneRooms}
              sceneOffset={sceneOffset}
              onStatusChange={handleLightingStatus}
            />
          </Suspense>
          <SunLight
            planRadius={planRadius}
            active
            gain={lighting.daylightIntensity}
            tint={lighting.daylightColor}
          />
        </>
      ) : (
        <>
          <hemisphereLight
            intensity={sunlight.enabled ? (daylight ? 0.4 : 0.12) : 0.6}
            groundColor="#8a7260"
            color="#f5e8d5"
          />
          <ambientLight intensity={sunlight.enabled ? (daylight ? 0.16 : 0.09) : 0.2} color="#f5e8d5" />
          {sunlight.enabled ? (
            <SunLight planRadius={planRadius} />
          ) : (
            <>
              <directionalLight
                castShadow
                position={[6, 9, 5]}
                intensity={1.3}
                color="#fff8f0"
                shadow-mapSize={[2048, 2048]}
              />
              <directionalLight position={[-5, 4, -6]} intensity={0.5} color="#f0d5b8" />
            </>
          )}
          <spotLight position={[0, room.height + 2.5, 0]} angle={0.55} intensity={0.4} color="#fff8f0" />
        </>
      )}

      <group position={sceneOffset}>
        {sceneRooms.map((roomItem) => {
          const isActive = roomItem.id === selectedRoom?.id
          return (
            <Room
              key={roomItem.id}
              room={roomItem}
              showCeiling={useFirstPerson}
              interactive={isActive}
              onFurniturePointerDown={isActive ? handleFurniturePointerDown : undefined}
              onFloorPointerMove={isActive ? handleFloorPointerMove : undefined}
              onFloorPointerDown={isActive ? handleFloorPointerDown : undefined}
            />
          )
        })}
      </group>

      {useFirstPerson ? (
        <FirstPersonController
          roomWidth={room.width}
          roomDepth={room.depth}
          roomHeight={room.height}
          eyeHeight={preset.position[1]}
          doors={selectedDoors}
          furniture={selectedRoomFurniture}
          settings={firstPerson}
          onLockChange={onFirstPersonLockChange}
          allowGrab={!placementTemplate && !movingFurnitureId}
          setNearbyFurnitureId={setNearbyFurnitureId}
          grabbedFurnitureId={grabbedFurnitureId}
          setGrabbedFurnitureId={setGrabbedFurnitureId}
        />
      ) : (
        <OrbitControls
          enablePan
          enableDamping
          dampingFactor={0.08}
          zoomSpeed={0.85}
          panSpeed={0.7}
          minDistance={minDistance}
          maxDistance={maxDistance}
          maxPolarAngle={resolvedCameraMode === 'top' ? Math.PI / 2.01 : Math.PI / 2.02}
          target={preset.target}
        />
      )}

      <EffectComposer>
        <Bloom intensity={0.35} luminanceThreshold={0.7} mipmapBlur />
        <Vignette eskil={false} offset={0.19} darkness={0.56} />
      </EffectComposer>

      <group position={[activeRoomOrigin[0], 0, activeRoomOrigin[1]]}>
        {placementTemplate && ghostPosition && (
          <mesh
            position={ghostPosition}
            rotation={[0, ghostRotationY, 0]}
            scale={placementTemplate.scale}
            renderOrder={2}
          >
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial
              color={ghostBlocked ? '#e76b6b' : placementTemplate.material?.color ?? '#7aa8c7'}
              transparent
              opacity={0.35}
              wireframe
            />
          </mesh>
        )}

        {placementTemplate && (guideLines.x !== null || guideLines.z !== null) && (
          <group>
            {guideLines.x !== null && (
              <mesh position={[guideLines.x, 0.02, 0]}>
                <boxGeometry args={[0.02, 0.02, room.depth]} />
                <meshStandardMaterial color="#7dd3fc" transparent opacity={0.6} />
              </mesh>
            )}
            {guideLines.z !== null && (
              <mesh position={[0, 0.02, guideLines.z]}>
                <boxGeometry args={[room.width, 0.02, 0.02]} />
                <meshStandardMaterial color="#7dd3fc" transparent opacity={0.6} />
              </mesh>
            )}
          </group>
        )}
      </group>

      {placementTemplate && (
        <Html fullscreen style={{ pointerEvents: 'none' }}>
          <div className="placement-hud">
            <div className="placement-hud-title">
              Placing: {placementTemplate.label ?? placementTemplate.type}
            </div>
            <div className="placement-hud-row">
              Rotation: {ghostRotationY.toFixed(2)} rad
            </div>
            <div className="placement-hud-row">
              Snap: {placementTemplate.snapToGrid ? 'On' : 'Off'}
            </div>
            <div className="placement-hud-row">
              Keys: Enter places, Q/E rotate, G toggle snap, Esc cancel
            </div>
            {ghostBlocked && (
              <div className="placement-hud-warning">Blocked: outside the room or overlaps another item.</div>
            )}
          </div>
        </Html>
      )}

      {useFirstPerson && (nearbyFurnitureId || grabbedFurnitureId) && !placementTemplate && !movingFurnitureId && (
        <Html fullscreen style={{ pointerEvents: 'none' }}>
          <div className="fp-furniture-hint">
            {grabbedFurnitureId
              ? 'Dragging furniture. Click again or press F to release.'
              : 'Furniture nearby: press F to move it.'}
          </div>
        </Html>
      )}

      </Canvas>

      {contextLost && (
        <div className="editor-canvas-fallback editor-canvas-context-overlay" role="alert">
          <h3>3D renderer lost its graphics context.</h3>
          <p>Your work is safe. Retry the 3D view to rebuild the renderer.</p>
          <button type="button" className="editor-action-btn" onClick={retry3D}>
            Retry 3D
          </button>
        </div>
      )}
    </div>
  )
}
