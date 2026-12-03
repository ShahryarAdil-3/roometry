// Imported geometry has centered unit bounds; the outer scale is its size.
import { useEffect, useState } from 'react'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { disposeModelScenes, parseGlb, prepareModelScene } from '@utils/glbModels'

// Only mounted placements retain templates. There are no idle cache entries.
// A lease also protects a pending load, including StrictMode/unmount races.
const templateCache = new Map()
const acquireTemplate = (url) => {
  let entry = templateCache.get(url)
  if (!entry) {
    entry = { users: 0, scenes: null, controller: new AbortController() }
    templateCache.set(url, entry)
    entry.promise = fetch(url, { signal: entry.controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('The model could not be loaded.')
        return response.arrayBuffer()
      })
      .then(parseGlb)
      .then((gltf) => {
        try {
          const metrics = prepareModelScene(gltf.scene)
          if ([metrics.size.x, metrics.size.y, metrics.size.z].some((size) => !Number.isFinite(size) || size <= 0)) {
            throw new Error('The model must have nonzero dimensions on every axis.')
          }
          if (entry.users === 0) disposeModelScenes(gltf.scenes)
          else entry.scenes = gltf.scenes
          return { scene: gltf.scene, ...metrics }
        } catch (error) {
          disposeModelScenes(gltf.scenes)
          throw error
        }
      })
      .catch((error) => {
        if (templateCache.get(url) === entry) templateCache.delete(url)
        throw error
      })
  }
  entry.users += 1
  return {
    promise: entry.promise,
    release: () => {
      entry.users -= 1
      if (entry.users !== 0) return
      if (templateCache.get(url) === entry) templateCache.delete(url)
      entry.controller.abort()
      if (entry.scenes) disposeModelScenes(entry.scenes)
      entry.scenes = null
    },
  }
}

function FallbackBlock({ failed }) {
  return (
    <group name="imported-model" userData={{ loaded: false, failed }}>
      <mesh castShadow>
        <boxGeometry args={[1, 1, 1]} />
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
  const [result, setResult] = useState({ url: null, template: null, clone: null, failed: false })
  const current = result.url === url ? result : null

  useEffect(() => {
    let active = true
    let clone = null
    if (!url) return undefined

    const lease = acquireTemplate(url)
    lease.promise
      .then((template) => {
        if (!active) return
        // Skeletons/transforms belong to this placement. Geometry, materials,
        // textures and image bitmaps belong to the leased template.
        clone = cloneSkeleton(template.scene)
        setResult({ url, template, clone, failed: false })
      })
      .catch(() => {
        if (active) setResult({ url, template: null, clone: null, failed: true })
      })

    return () => {
      active = false
      const skeletons = new Set()
      clone?.traverse((object) => { if (object.skeleton) skeletons.add(object.skeleton) })
      skeletons.forEach((skeleton) => skeleton.dispose())
      lease.release()
    }
  }, [url])

  const { template, clone } = current ?? {}
  if (!clone || !template) {
    return <FallbackBlock failed={!url || Boolean(current?.failed)} />
  }

  return (
    <group
      name="imported-model"
      userData={{ loaded: true }}
      scale={[1 / template.size.x, 1 / template.size.y, 1 / template.size.z]}
      dispose={null}
    >
      <group position={[-template.center.x, -template.center.y, -template.center.z]}>
        <primitive object={clone} />
      </group>
    </group>
  )
}
