// Directional sun light driven by the sunlight-study settings.
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Color } from 'three'
import { useSceneStore } from '@store/useSceneStore'
import { getSunPosition, sunColor, sunIntensity, sunVector } from '@utils/sunPosition'

// Simulated minutes per real second while the sweep animates (~32 s per day).
const MINUTES_PER_SECOND = 45
const UPDATE_INTERVAL_SECONDS = 0.15

export default function SunLight({ planRadius = 8, active, gain = 1, tint }) {
  const sunlight = useSceneStore((state) => state.sunlight)
  const { latitude, date, timeMinutes } = sunlight
  const carryRef = useRef(0)

  const sun = useMemo(
    () => getSunPosition({ latitude, date, timeMinutes }),
    [latitude, date, timeMinutes],
  )
  const distance = Math.max(14, planRadius * 2.2)
  const position = sunVector(sun, distance)
  const intensity = sun.elevationDeg > 0
    ? sunIntensity(sun.elevationDeg) * (Number.isFinite(gain) ? Math.max(0, gain) : 1)
    : 0
  const color = useMemo(() => {
    const base = sunColor(sun.elevationDeg)
    return tint ? new Color(base).multiply(new Color(tint)) : base
  }, [sun.elevationDeg, tint])
  const shadowRadius = Math.max(7, planRadius + 2)

  useFrame((_, delta) => {
    if (!sunlight.animate || (!sunlight.enabled && !active)) {
      carryRef.current = 0
      return
    }

    carryRef.current += delta
    if (carryRef.current < UPDATE_INTERVAL_SECONDS) {
      return
    }

    const step = carryRef.current * MINUTES_PER_SECOND
    carryRef.current = 0
    const { sunlight: current, setSunlight } = useSceneStore.getState()
    setSunlight({ timeMinutes: (current.timeMinutes + step) % 1440 })
  })

  return (
    <directionalLight
      castShadow
      position={position}
      intensity={intensity}
      color={color}
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-shadowRadius}
      shadow-camera-right={shadowRadius}
      shadow-camera-top={shadowRadius}
      shadow-camera-bottom={-shadowRadius}
      shadow-camera-near={0.5}
      shadow-camera-far={distance * 2.4}
      shadow-bias={-0.0004}
    />
  )
}
