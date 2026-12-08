// 3D scene canvas with controls and placement UI.
import { Canvas } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Room from '@scenes/Room'
import { DEFAULT_ROOM_DIMENSIONS, getRoomPolygon, useSceneStore } from '@store/useSceneStore'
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
  const floorPlan = useSceneStore((state) => state.floorPlan)
  const [nearbyFurnitureId, setNearbyFurnitureId] = useState(null)
  const [grabbedFurnitureId, setGrabbedFurnitureId] = useState(null)
  const [ghostPosition, setGhostPosition] = useState(null)
  const [movingFurnitureId, setMovingFurnitureId] = useState(null)
  const [guideLines, setGuideLines] = useState({ x: null, z: null })
  const [contextLost, setContextLost] = useState(false)
  const [canvasKey, setCanvasKey] = useState(0)
  const [rendererReady, setRendererReady] = useState(false)
  const contextCleanupRef = useRef(null)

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
        label: item.label,
      })
      setMovingFurnitureId(item.id)
      setGhostPosition(item.position)
      setGuideLines({ x: null, z: null })
      setGrabbedFurnitureId(null)
    }

    window.addEventListener('keydown', onKeyDown)

    return () => window.removeEventListener('keydown', onKeyDown)
  }, [nearbyFurnitureId, placementTemplate?.snapToGrid, selectedRoomFurniture, setFurniturePlacement, useFirstPerson])

  const isPlacementBlocked = useCallback((position) => {
    const scale = placementTemplate?.scale
    const yaw = placementTemplate?.rotationY ?? 0
    if (!position || !scale || scale.length !== 3 ||
        !position.every(Number.isFinite) || !scale.every((value) => Number.isFinite(value) && value > 0) || !Number.isFinite(yaw)) {
      return true
    }
    if (!isFootprintInsidePolygon([position[0], position[2]], scale[0] / 2, scale[2] / 2, yaw, placementPolygon.polygon)) {
      return true
    }
    const footprint = getFootprintCorners(position[0], position[2], scale[0] / 2, scale[2] / 2, yaw)
    return selectedRoomFurniture.some((item) => item.id !== movingFurnitureId && polygonsOverlap(
      footprint,
      getFootprintCorners(item.position[0], item.position[2], item.scale[0] / 2, item.scale[2] / 2, item.rotation?.[1] ?? 0),
    ))
  }, [movingFurnitureId, placementPolygon, placementTemplate, selectedRoomFurniture])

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
      label: item.label,
    })
    setMovingFurnitureId(furnitureId)
    setGhostPosition(item.position)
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
      return {
        position: [clampedX, halfY, clampedZ],
        guideX: placementPolygon.rectangular && clampedX === rawX ? guideX : null,
        guideZ: placementPolygon.rectangular && clampedZ === rawZ ? guideZ : null,
      }
    },
    [floorPlan.snapStep, placementPolygon, placementTemplate, room.depth, room.width],
  )

  const handleFloorPointerMove = useCallback(
    (event) => {
      if (!placementTemplate) {
        if (ghostPosition) {
          setGhostPosition(null)
        }
        return
      }

      const next = clampPlacementPoint({
        x: event.point.x - activeRoomOrigin[0],
        z: event.point.z - activeRoomOrigin[1],
      })
      if (next) {
        setGhostPosition(next.position)
        setGuideLines({ x: next.guideX, z: next.guideZ })
      }
    },
    [activeRoomOrigin, clampPlacementPoint, ghostPosition, placementTemplate],
  )

  const commitPlacement = useCallback(
    (position) => {
      if (!placementTemplate || !position || isPlacementBlocked(position)) {
        return false
      }

      if (movingFurnitureId) {
        updateFurniture(movingFurnitureId, {
          position,
          rotation: [0, placementTemplate.rotationY ?? 0, 0],
        })
        setMovingFurnitureId(null)
      } else {
        addFurniture({
          id: `furniture-${Date.now()}`,
          type: placementTemplate.type,
          roomId: placementTemplate.roomId,
          position,
          rotation: [0, placementTemplate.rotationY ?? 0, 0],
          scale: placementTemplate.scale,
          material: placementTemplate.material,
          modelId: placementTemplate.modelId,
          label: placementTemplate.label,
        })
      }
      setGuideLines({ x: null, z: null })
      return true
    },
    [addFurniture, isPlacementBlocked, movingFurnitureId, placementTemplate, updateFurniture],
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

  return (
    <div
      className="editor-canvas-stage"
      data-renderer-ready={rendererReady ? 'true' : 'false'}
      data-scene-rooms={floorPlan.rooms.length}
      data-scene-focus={selectedRoom?.id ?? 'none'}
      data-sunlight={sunlight.enabled ? 'on' : 'off'}
      data-sun-elevation={sunInfo.elevationDeg.toFixed(1)}
      data-sun-time={String(sunlight.timeMinutes)}
    >
      <Canvas
        key={canvasKey}
        shadows
        camera={{ position: preset.position, fov: preset.fov }}
        dpr={[1, 2]}
        onCreated={handleCanvasCreated}
      >
      <CameraSync preset={preset} />
      <color attach="background" args={['#d4cfc8']} />
      <fog
        attach="fog"
        args={['#d4cfc8', Math.max(10, planRadius * 1.2), Math.max(36, planRadius * 3.4)]}
      />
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
            rotation={[0, placementTemplate.rotationY ?? 0, 0]}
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
              Rotation: {(placementTemplate.rotationY ?? 0).toFixed(2)} rad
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
