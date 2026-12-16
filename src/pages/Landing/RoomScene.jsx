import { useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, RoundedBox } from '@react-three/drei'

function Block({ at, size, color, radius = 0.025, ...props }) {
  return (
    <RoundedBox position={at} args={size} radius={radius} smoothness={2} castShadow receiveShadow {...props}>
      <meshStandardMaterial color={color} roughness={0.86} />
    </RoundedBox>
  )
}

function Plant({ position, scale = 1 }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.23, 0]} castShadow>
        <cylinderGeometry args={[0.23, 0.16, 0.46, 24]} />
        <meshStandardMaterial color="#c69f7d" roughness={0.95} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((leaf) => (
        <group key={leaf} rotation={[0, leaf * 1.05, 0]}>
          <mesh position={[0.15, 0.77 + (leaf % 2) * 0.18, 0]} rotation={[0, 0, -0.55]} scale={[0.16, 0.42, 0.055]} castShadow>
            <sphereGeometry args={[1, 12, 12]} />
            <meshStandardMaterial color={leaf % 2 ? '#56764b' : '#739562'} roughness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function LivingRoom({ wallColor, evening }) {
  return (
    <group position={[0, -0.65, 0]}>
      <Block at={[0, -0.15, 0]} size={[5.3, 0.28, 4.3]} color="#d3c4ae" radius={0.06} />
      {Array.from({ length: 14 }, (_, index) => (
        <Block key={index} at={[-2.44 + index * 0.375, 0.007, 0]} size={[0.366, 0.028, 4.08]} color={index % 3 === 0 ? '#ded0b8' : '#e5d9c4'} radius={0.006} />
      ))}
      <Block at={[0, 1.25, -2.06]} size={[5.3, 2.5, 0.14]} color={wallColor} />
      <Block at={[-2.58, 1.25, 0]} size={[0.14, 2.5, 4.16]} color={wallColor} />
      <Block at={[0, 0.08, -1.94]} size={[5.12, 0.15, 0.04]} color="#f2eee2" radius={0.005} />
      <Block at={[-2.47, 0.08, 0]} size={[0.04, 0.15, 4.1]} color="#f2eee2" radius={0.005} />
      <Block at={[-2.475, 1.5, 0.05]} size={[0.07, 1.38, 1.85]} color="#f6f2e8" />
      <Block at={[-2.425, 1.5, 0.05]} size={[0.025, 1.19, 1.66]} color={evening ? '#7f969b' : '#c4d9db'} radius={0.004} />
      <Block at={[-2.395, 1.5, 0.05]} size={[0.04, 1.24, 0.06]} color="#f6f2e8" radius={0.005} />
      <Block at={[-2.395, 1.5, 0.05]} size={[0.04, 0.06, 1.7]} color="#f6f2e8" radius={0.005} />
      <Block at={[-0.15, 0.055, 0.3]} size={[3.4, 0.04, 2.4]} color="#ece5d9" radius={0.018} />
      {[-1.55, -1.48, 1.15, 1.22].map((x) => <Block key={x} at={[x, 0.081, 0.3]} size={[0.025, 0.006, 2.28]} color="#bbab91" radius={0.001} />)}
      <group position={[-0.4, 0, -1.22]}>
        <Block at={[0, 0.25, 0]} size={[2.65, 0.27, 0.9]} color="#365644" radius={0.09} />
        <Block at={[0, 0.7, -0.37]} size={[2.66, 0.73, 0.23]} color="#456953" radius={0.075} />
        {[-1.24, 1.24].map((x) => <Block key={x} at={[x, 0.52, 0.03]} size={[0.22, 0.5, 0.95]} color="#456953" radius={0.07} />)}
        {[-0.58, 0.58].map((x) => <Block key={x} at={[x, 0.45, 0.09]} size={[1.1, 0.19, 0.71]} color="#69876b" radius={0.075} />)}
        <Block at={[-0.85, 0.76, -0.1]} size={[0.4, 0.4, 0.16]} color="#d8ccae" radius={0.06} rotation={[0.12, 0, 0.2]} />
        <Block at={[0.81, 0.75, -0.1]} size={[0.39, 0.39, 0.16]} color="#b98064" radius={0.06} rotation={[0.12, 0, -0.2]} />
        {[-1.06, 1.06].flatMap((x) => [-0.26, 0.3].map((z) => <Block key={`${x}-${z}`} at={[x, 0.09, z]} size={[0.08, 0.18, 0.08]} color="#66503b" radius={0.01} />))}
      </group>
      <group position={[-0.2, 0, 0.25]}>
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.65, 0.65, 0.1, 48]} />
          <meshStandardMaterial color="#a27e57" roughness={0.72} />
        </mesh>
        <mesh position={[0, 0.24, 0]} castShadow>
          <cylinderGeometry args={[0.22, 0.3, 0.4, 24]} />
          <meshStandardMaterial color="#8b6948" roughness={0.8} />
        </mesh>
        <Block at={[-0.15, 0.51, 0]} size={[0.36, 0.035, 0.25]} color="#ddd4b9" radius={0.005} rotation={[0, 0.2, 0]} />
        <mesh position={[0.23, 0.57, 0.05]} castShadow>
          <cylinderGeometry args={[0.07, 0.055, 0.16, 20]} />
          <meshStandardMaterial color="#ede7d8" />
        </mesh>
      </group>
      <group position={[1.66, 0, 0.83]} rotation={[0, -0.35, 0]}>
        <Block at={[0, 0.43, 0]} size={[0.79, 0.18, 0.76]} color="#c59774" radius={0.1} />
        <Block at={[0, 0.79, 0.31]} size={[0.79, 0.66, 0.18]} color="#c59774" radius={0.08} />
        {[-0.29, 0.29].flatMap((x) => [-0.26, 0.26].map((z) => <Block key={`${x}-${z}`} at={[x, 0.22, z]} size={[0.065, 0.44, 0.065]} color="#69563f" radius={0.01} />))}
      </group>
      <Block at={[-0.5, 1.73, -1.96]} size={[0.98, 1.12, 0.065]} color="#a98663" radius={0.01} />
      <Block at={[-0.5, 1.73, -1.916]} size={[0.85, 0.99, 0.02]} color="#eee7d7" radius={0.005} />
      <mesh position={[-0.5, 1.84, -1.897]}>
        <circleGeometry args={[0.25, 40]} />
        <meshStandardMaterial color="#b77855" />
      </mesh>
      <Block at={[-0.5, 1.44, -1.889]} size={[0.71, 0.17, 0.018]} color="#75866a" radius={0.005} />
      <Block at={[1.72, 1.4, -1.79]} size={[1.12, 0.08, 0.42]} color="#ac8b66" />
      {[0, 1, 2, 3].map((i) => <Block key={i} at={[1.4 + i * 0.1, 1.64, -1.79]} size={[0.085, 0.41 - i * 0.03, 0.25]} color={['#b47f62', '#e3d8bf', '#708372', '#bfab84'][i]} radius={0.005} />)}
      <Plant position={[1.98, 0, -1.17]} />
      <Plant position={[-1.9, 0, 1.27]} scale={0.72} />
      <mesh position={[1.92, 1.6, -1.78]} castShadow>
        <sphereGeometry args={[0.14, 20, 20]} />
        <meshStandardMaterial color="#ece3d1" />
      </mesh>
    </group>
  )
}

function ViewControls({ controlsRef, onRotate, onReady }) {
  useEffect(() => {
    controlsRef.current.saveState()
    onReady(true)
  }, [controlsRef, onReady])
  return <OrbitControls ref={controlsRef} onStart={onRotate} makeDefault enablePan={false} enableZoom={false} enableDamping={false} target={[0, 0.35, 0]} minPolarAngle={0.55} maxPolarAngle={1.25} minAzimuthAngle={-0.35} maxAzimuthAngle={1.4} />
}

// Lets the whole room lean a few degrees toward the mouse so the hero feels
// alive without fighting the orbit camera. Runs only while settling because the
// canvas renders on demand.
function PointerDrift({ enabled, children }) {
  const groupRef = useRef(null)
  const target = useRef({ x: 0, y: 0 })
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    if (!enabled) return undefined
    const el = gl.domElement
    const move = (event) => {
      if (event.pointerType !== 'mouse') return
      const rect = el.getBoundingClientRect()
      target.current.x = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1
      target.current.y = ((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1
      invalidate()
    }
    const rest = () => {
      target.current.x = 0
      target.current.y = 0
      invalidate()
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', rest)
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', rest)
    }
  }, [enabled, gl, invalidate])

  useFrame(() => {
    const group = groupRef.current
    if (!group || !enabled) return
    const goalY = target.current.x * 0.07
    const goalX = -target.current.y * 0.03
    group.rotation.y += (goalY - group.rotation.y) * 0.12
    group.rotation.x += (goalX - group.rotation.x) * 0.12
    if (Math.abs(goalY - group.rotation.y) > 0.0006 || Math.abs(goalX - group.rotation.x) > 0.0006) invalidate()
  })

  return <group ref={groupRef}>{children}</group>
}

export default function RoomScene({ wallColor, evening, controlsRef, onReady, onRotate, interactive = false }) {
  return (
    <Canvas
      shadows="percentage"
      frameloop="demand"
      dpr={[1, 1.5]}
      camera={{ position: [7.7, 6.6, 9], fov: 35 }}
      gl={{ antialias: true, alpha: true }}
      aria-label="Interactive 3D living room. Use the rotate buttons or drag to look around."
    >
      <ambientLight intensity={evening ? 0.75 : 1.5} color={evening ? '#ffe0ba' : '#ffffff'} />
      <hemisphereLight args={['#f5eee2', '#8c997d', 1.2]} />
      <directionalLight position={[-3, 7, 5]} intensity={evening ? 1.7 : 3} color={evening ? '#ffc787' : '#fff6df'} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-normalBias={0.03} />
      <PointerDrift enabled={interactive}>
        <LivingRoom wallColor={wallColor} evening={evening} />
      </PointerDrift>
      <ViewControls controlsRef={controlsRef} onRotate={onRotate} onReady={onReady} />
    </Canvas>
  )
}
