// Opt-in lighting rig: draws a warm/cool point light for each placed fixture.
// Loaded lazily only while lighting mode is enabled so the default editor never
// pays for this module or creates fixture lights.
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { getRoomPolygon } from '@store/useSceneStore'
import { useAssetCatalog } from '@hooks/useAssetCatalog'
import { getPolygonBounds } from '@utils/roomGeometry'
import {
  getBulbLocalOffset,
  selectFixtureLights,
  temperatureColor,
} from '@utils/lighting'

// UI intensity is a 0-200 room-lighting scale; physical candela needs a higher
// value at domestic distances so a default 65 reads as a warm pool, not a dim dot.
const FIXTURE_LIGHT_GAIN = 2.2

function FixtureSpot({ fixture, bulbPosition }) {
  const { item, light, castShadow } = fixture
  const [bx, by, bz] = bulbPosition
  const lightRef = useRef(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  const color = useMemo(() => temperatureColor(light.temperature), [light.temperature])

  useEffect(() => {
    // Aim straight down from the bulb at the floor below it.
    target.position.set(bx, Math.max(0.02, by - 1.4), bz)
    target.updateMatrixWorld(true)
    if (lightRef.current) {
      lightRef.current.target = target
      lightRef.current.target.updateMatrixWorld(true)
    }
  }, [bx, by, bz, target])

  return (
    <>
      <primitive object={target} />
      <spotLight
        ref={lightRef}
        name={`fixture-light:${item.id}`}
        position={[bx, by, bz]}
        intensity={light.intensity * FIXTURE_LIGHT_GAIN}
        color={color}
        angle={Math.PI / 2.5}
        penumbra={0.55}
        distance={Math.max(8, by + 6)}
        decay={2}
        castShadow={castShadow}
        shadow-mapSize-width={512}
        shadow-mapSize-height={512}
        shadow-bias={-0.0005}
      />
      <group name={`fixture-bulb:${item.id}`} position={[bx, by, bz]}>
        <mesh>
          <sphereGeometry args={[0.04, 12, 8]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      </group>
    </>
  )
}

export default function LightingRig({
  furniture,
  sceneRooms = [],
  sceneOffset = [0, 0, 0],
  onStatusChange,
}) {
  const { items: catalog, loading } = useAssetCatalog('furniture', true)
  const fixtures = useMemo(() => selectFixtureLights(furniture, catalog), [furniture, catalog])

  const roomCenters = useMemo(() => {
    const centers = new Map()
    for (const room of sceneRooms) {
      const polygon = getRoomPolygon(room)
      if (!polygon.length) continue
      const bounds = getPolygonBounds(polygon)
      centers.set(room.id, [
        sceneOffset[0] + bounds.centerX,
        sceneOffset[2] + bounds.centerZ,
      ])
    }
    return centers
  }, [sceneRooms, sceneOffset])

  useEffect(() => {
    if (loading) {
      onStatusChange?.({ ready: false, fixtureLights: 0, shadowLights: 0 })
      return
    }
    onStatusChange?.({
      ready: true,
      fixtureLights: fixtures.length,
      shadowLights: fixtures.filter((entry) => entry.castShadow).length,
    })
  }, [fixtures, loading, onStatusChange])

  return (
    <>
      {fixtures.map((fixture) => {
        const { item, definition } = fixture
        const center = roomCenters.get(item.roomId) ?? [0, 0]
        const scale = item.scale ?? definition.scale ?? [0.4, 0.4, 0.4]
        const [ox, oy, oz] = getBulbLocalOffset(definition, scale)
        const yaw = item.rotation?.[1] ?? 0
        const cos = Math.cos(yaw)
        const sin = Math.sin(yaw)
        // World-space bulb: room centre + fixture offset + rotated local bulb.
        const bx = center[0] + (item.position?.[0] ?? 0) + ox * cos + oz * sin
        const by = (item.position?.[1] ?? 0) + oy
        const bz = center[1] + (item.position?.[2] ?? 0) - ox * sin + oz * cos
        return (
          <FixtureSpot
            key={item.id}
            fixture={fixture}
            bulbPosition={[bx, by, bz]}
          />
        )
      })}
    </>
  )
}
