import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { isLocalAssetPath, isLocalTextureUrl } from '../utils/materialLibrary'

// On-demand, reference-counted texture cache. Assets are fetched only while a
// surface actually references them; the last lease disposes the GPU texture.
const textureCache = new Map()
const textureLoader = new THREE.TextureLoader()

const acquireTexture = (url, colorSpace) => {
  const key = `${colorSpace}:${url}`
  let entry = textureCache.get(key)
  if (!entry) {
    entry = { users: 0, texture: null, promise: null }
    entry.promise = new Promise((resolve, reject) => {
      textureLoader.load(
        url,
        (texture) => {
          texture.wrapS = THREE.RepeatWrapping
          texture.wrapT = THREE.RepeatWrapping
          texture.colorSpace = colorSpace
          texture.anisotropy = 4
          texture.needsUpdate = true
          entry.texture = texture
          resolve(texture)
        },
        undefined,
        (error) => {
          if (textureCache.get(key) === entry) textureCache.delete(key)
          reject(error)
        },
      )
    })
    textureCache.set(key, entry)
  }
  entry.users += 1
  let released = false
  return {
    promise: entry.promise,
    release() {
      if (released) return
      released = true
      entry.users -= 1
      if (entry.users > 0) return
      if (textureCache.get(key) === entry) textureCache.delete(key)
      entry.texture?.dispose()
      entry.texture = null
    },
  }
}

const EMPTY_MAPS = { map: null, roughnessMap: null, normalMap: null }
const localDefinitionPath = (value) => typeof value === 'string' && isLocalAssetPath(value) ? value.trim() : null

// Resolves a catalog entry (albedo/roughness/normal) or a legacy local
// textureUrl into Three textures with the correct colour spaces.
export const usePbrMaps = (material, entry) => {
  const [result, setResult] = useState({ key: '', maps: EMPTY_MAPS })
  const materialId = material?.materialId
  const legacyUrl = material?.textureUrl
  const entryKey = entry
    ? `${entry.id ?? ''}|${entry.albedo ?? ''}|${entry.roughnessMap ?? ''}|${entry.normalMap ?? ''}`
    : ''
  const legacyKey = !entry && materialId === undefined && typeof legacyUrl === 'string' && isLocalTextureUrl(legacyUrl)
    ? legacyUrl.trim() : ''
  const requestKey = entryKey ? `pbr:${entryKey}` : legacyKey ? `legacy:${legacyKey}` : ''

  useEffect(() => {
    if (!entry && !legacyKey) return undefined
    const leases: Array<{ promise: Promise<THREE.Texture>; release: () => void }> = []
    let active = true
    const next = { ...EMPTY_MAPS }
    const publish = () => {
      if (active) setResult({ key: requestKey, maps: { ...next } })
    }
    const load = (url, colorSpace, slot) => {
      const safeUrl = localDefinitionPath(url)
      if (!safeUrl) return
      const lease = acquireTexture(safeUrl, colorSpace)
      leases.push(lease)
      lease.promise.then((texture) => {
        if (!active) return
        next[slot] = texture
        publish()
      }).catch(() => {
        // A missing map falls back to the flat material colour.
      })
    }

    if (entry) {
      load(entry.albedo, THREE.SRGBColorSpace, 'map')
      load(entry.roughnessMap, THREE.NoColorSpace, 'roughnessMap')
      load(entry.normalMap, THREE.NoColorSpace, 'normalMap')
    } else if (legacyKey) {
      load(legacyKey, THREE.SRGBColorSpace, 'map')
    }

    return () => {
      active = false
      leases.forEach((lease) => lease.release())
    }
  }, [requestKey, legacyKey, entry])

  return result.key === requestKey && requestKey ? result.maps : EMPTY_MAPS
}

export const applyPhysicalUvs = (geometry, uvForVertex) => {
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  let uv = geometry.attributes.uv
  if (!uv) {
    uv = new THREE.BufferAttribute(new Float32Array(position.count * 2), 2)
    geometry.setAttribute('uv', uv)
  }
  for (let index = 0; index < position.count; index += 1) {
    const result = uvForVertex(
      position.getX(index), position.getY(index), position.getZ(index),
      normal ? normal.getX(index) : 0,
      normal ? normal.getY(index) : 0,
      normal ? normal.getZ(index) : 1,
    )
    uv.setXY(index, result[0], result[1])
  }
  uv.needsUpdate = true
}
