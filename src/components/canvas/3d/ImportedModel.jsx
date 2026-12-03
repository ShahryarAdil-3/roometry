// Renders a user-imported .glb model, normalised to a sensible furniture size.
import { useEffect, useMemo, useState } from 'react'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { prepareModelScene } from '@utils/glbModels'

const TARGET_SIZE = 1.2

// Parsed models are shared per URL; each placement renders a clone so the
// same uploaded file can be placed several times without re-parsing.
const templateCache = new Map()
const loadTemplate = (url) => {
  if (!templateCache.has(url)) {
    const promise = new GLTFLoader()
      .loadAsync(url)
      .then((gltf) => ({ scene: gltf.scene, ...prepareModelScene(gltf.scene) }))
    templateCache.set(url, promise)
    promise.catch(() => templateCache.delete(url))
  }
  return templateCache.get(url)
}

function FallbackBlock({ failed }) {
  return (
    <group name="imported-model" userData={{ loaded: false, failed }}>
      <mesh castShadow>
        <boxGeometry args={[0.8, 0.8, 0.8]} />
        <meshStandardMaterial
          color={failed ? '#c97b6b' : '#9aa7b4'}
          wireframe={failed}
          transparent={!failed}
          opacity={failed ? 1 : 0.5}
        />
      </mesh>
    </group>
  )
}

export default function ImportedModel({ url }) {
  const [result, setResult] = useState({ url: null, template: null, failed: false })
  const current = result.url === url ? result : null

  useEffect(() => {
    let active = true
    if (!url) {
      return undefined
    }

    loadTemplate(url)
      .then((next) => {
        if (active) setResult({ url, template: next, failed: false })
      })
      .catch(() => {
        if (active) setResult({ url, template: null, failed: true })
      })

    return () => {
      active = false
    }
  }, [url])

  const template = current?.template ?? null
  const clone = useMemo(
    () => (template ? cloneSkeleton(template.scene) : null),
    [template],
  )

  if (!clone || !template) {
    return <FallbackBlock failed={!url || Boolean(current?.failed)} />
  }

  const scale = TARGET_SIZE / template.maxDimension
  return (
    <group
      name="imported-model"
      userData={{ loaded: true }}
      scale={scale}
    >
      <group position={[-template.center.x, -template.center.y, -template.center.z]}>
        <primitive object={clone} />
      </group>
    </group>
  )
}
