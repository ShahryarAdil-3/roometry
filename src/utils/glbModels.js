// Validation and loading helpers for user-supplied binary glTF (.glb) models.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

// Uploaded models are stored as data URLs in the persisted scene, so keep the
// limit modest: base64 inflates by ~33% and localStorage is typically 5 MB.
export const MAX_MODEL_MB = 1
export const MAX_MODEL_BYTES = MAX_MODEL_MB * 1024 * 1024

export const SAMPLE_MODEL_ID = 'sample-chair'
export const SAMPLE_MODEL_NAME = 'Sample chair (demo)'
export const SAMPLE_MODEL_PATH = '/models/sample-chair.glb'

export function validateModelFile(file) {
  if (!file) {
    return 'Choose a .glb model file first.'
  }
  if (!/\.glb$/i.test(file.name)) {
    return 'Only binary glTF (.glb) files are supported.'
  }
  if (file.size > MAX_MODEL_BYTES) {
    return `This model is ${(file.size / 1024 / 1024).toFixed(1)} MB. Keep models under ${MAX_MODEL_MB} MB so they can be saved.`
  }
  return ''
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('The file could not be read.'))
    reader.readAsDataURL(file)
  })
}

// Strip lights and cameras, then measure the visible meshes. Throws a
// readable error for files with no usable geometry.
export function prepareModelScene(scene) {
  const removed = []
  scene.traverse((object) => {
    if (object.isLight || object.isCamera) {
      removed.push(object)
    }
  })
  removed.forEach((object) => object.parent?.remove(object))

  scene.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(scene, true)
  if (box.isEmpty()) {
    throw new Error('This .glb has no visible geometry.')
  }

  const size = box.getSize(new THREE.Vector3())
  const maxDimension = Math.max(size.x, size.y, size.z)
  if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
    throw new Error('This .glb has an invalid size.')
  }

  let meshCount = 0
  scene.traverse((object) => {
    if (object.isMesh && object.geometry) {
      meshCount += 1
      object.castShadow = true
      object.receiveShadow = true
    }
  })
  if (!meshCount) {
    throw new Error('This .glb contains no visible meshes.')
  }

  const center = box.getCenter(new THREE.Vector3())
  return { size, center, maxDimension, meshCount }
}

const invalidGlb = () => new Error('This file is not a valid .glb model.')
// The bundled chair is ~4 MB and is referenced by path, not persisted as base64.
// Keep its parser/resource ceiling separate from the 1 MB upload/storage limit.
const MAX_GLB_BYTES = 8 * 1024 * 1024
const validLength = (value) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_GLB_BYTES

// GLTFLoader accepts JSON and resolves URIs itself. Enforce the binary and
// self-contained resource policy BEFORE handing any bytes to the loader.
function validateGlbBytes(arrayBuffer) {
  if (!(arrayBuffer instanceof ArrayBuffer) || arrayBuffer.byteLength < 20 || arrayBuffer.byteLength > MAX_GLB_BYTES) {
    throw invalidGlb()
  }
  const view = new DataView(arrayBuffer)
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== arrayBuffer.byteLength) {
    throw invalidGlb()
  }
  let json
  let binLength = 0
  let chunkIndex = 0
  for (let offset = 12; offset < arrayBuffer.byteLength; chunkIndex += 1) {
    if (offset + 8 > arrayBuffer.byteLength) throw invalidGlb()
    const length = view.getUint32(offset, true)
    const type = view.getUint32(offset + 4, true)
    offset += 8
    if (length % 4 || offset + length > arrayBuffer.byteLength) throw invalidGlb()
    if (chunkIndex === 0 && type === 0x4e4f534a) {
      json = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(arrayBuffer, offset, length)))
    } else if (chunkIndex === 1 && type === 0x004e4942) {
      binLength = length
    } else {
      // Only the standard JSON + optional BIN layout is supported.
      throw invalidGlb()
    }
    offset += length
  }
  if (!json || json.asset?.version !== '2.0') throw invalidGlb()
  const arrays = ['buffers', 'bufferViews', 'accessors', 'images']
  for (const key of arrays) {
    if (json[key] !== undefined && !Array.isArray(json[key])) throw invalidGlb()
  }

  let resourceBytes = 0
  const embeddedLength = (uri, allowedMimes) => {
    if (typeof uri !== 'string') throw invalidGlb()
    const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]*={0,2})$/.exec(uri)
    if (!match || !allowedMimes.includes(match[1]) || !match[2].length || match[2].length % 4) throw invalidGlb()
    const length = match[2].length / 4 * 3 - (match[2].endsWith('==') ? 2 : match[2].endsWith('=') ? 1 : 0)
    if (!validLength(length)) throw invalidGlb()
    return length
  }
  const buffers = json.buffers ?? []
  buffers.forEach((buffer, index) => {
    if (!buffer || !validLength(buffer.byteLength) || !buffer.byteLength) throw invalidGlb()
    if (buffer.uri !== undefined) {
      if (embeddedLength(buffer.uri, ['application/octet-stream', 'application/gltf-buffer']) !== buffer.byteLength) throw invalidGlb()
    } else if (index !== 0 || buffer.byteLength > binLength || binLength - buffer.byteLength > 3) {
      throw invalidGlb()
    }
    resourceBytes += buffer.byteLength
  })
  const views = json.bufferViews ?? []
  views.forEach((bufferView) => {
    const offset = bufferView?.byteOffset ?? 0
    if (!bufferView || !Number.isInteger(bufferView.buffer) || !buffers[bufferView.buffer] ||
        !validLength(offset) || !validLength(bufferView.byteLength) || !bufferView.byteLength ||
        offset + bufferView.byteLength > buffers[bufferView.buffer].byteLength ||
        (bufferView.byteStride !== undefined && (!Number.isInteger(bufferView.byteStride) || bufferView.byteStride < 4 || bufferView.byteStride > 252 || bufferView.byteStride % 4))) {
      throw invalidGlb()
    }
  })
  const fitsView = (index, offset, length) => {
    if (!Number.isInteger(index) || !views[index] || !validLength(offset) || !validLength(length) || offset + length > views[index].byteLength) {
      throw invalidGlb()
    }
  }
  const componentBytes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }
  const componentCounts = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }
  let accessorBytes = 0
  for (const accessor of json.accessors ?? []) {
    const itemBytes = componentBytes[accessor?.componentType] * componentCounts[accessor?.type]
    if (!itemBytes || !validLength(accessor.count) || !accessor.count) throw invalidGlb()
    const length = accessor.count * itemBytes
    accessorBytes += length
    if (accessorBytes > MAX_GLB_BYTES) throw invalidGlb()
    if (accessor.bufferView !== undefined) {
      const stride = views[accessor.bufferView]?.byteStride ?? itemBytes
      if (stride < itemBytes) throw invalidGlb()
      fitsView(accessor.bufferView, accessor.byteOffset ?? 0, (accessor.count - 1) * stride + itemBytes)
    }
    if (accessor.sparse) {
      const { count, indices, values } = accessor.sparse
      if (!validLength(count) || count > accessor.count || !indices || !values || ![5121, 5123, 5125].includes(indices.componentType)) throw invalidGlb()
      fitsView(indices.bufferView, indices.byteOffset ?? 0, count * componentBytes[indices.componentType])
      fitsView(values.bufferView, values.byteOffset ?? 0, count * itemBytes)
    }
  }
  for (const image of json.images ?? []) {
    if (!image) throw invalidGlb()
    if (image.uri !== undefined) {
      if (image.bufferView !== undefined) throw invalidGlb()
      resourceBytes += embeddedLength(image.uri, ['image/png', 'image/jpeg'])
    } else if (!['image/png', 'image/jpeg'].includes(image.mimeType) || !Number.isInteger(image.bufferView) || !views[image.bufferView]) {
      throw invalidGlb()
    }
  }
  if (resourceBytes > MAX_GLB_BYTES) throw invalidGlb()
}

export function parseGlb(arrayBuffer) {
  return new Promise((resolve, reject) => {
    try {
      validateGlbBytes(arrayBuffer)
    } catch {
      reject(invalidGlb())
      return
    }
    const loader = new GLTFLoader()
    loader.parse(
      arrayBuffer,
      '',
      (gltf) => resolve(gltf),
      () => reject(new Error('This file is not a valid .glb model.')),
    )
  })
}

// Full check used before a model is added to the sidebar library.
export async function inspectGlb(arrayBuffer) {
  const gltf = await parseGlb(arrayBuffer)
  try {
    const metrics = prepareModelScene(gltf.scene)
    return {
      meshCount: metrics.meshCount,
      maxDimension: metrics.maxDimension,
      size: metrics.size,
    }
  } finally {
    disposeModelScenes(gltf.scenes)
  }
}

// The parsed template owns these resources. Placements share them while they
// hold a cache lease; callers must only dispose after the last lease ends.
export function disposeModelScenes(scenes) {
  const resources = new Set()
  const images = new Set()
  for (const scene of scenes) {
    scene.traverse((object) => {
      if (object.geometry) resources.add(object.geometry)
      if (object.skeleton) resources.add(object.skeleton)
      for (const material of [object.material].flat().filter(Boolean)) {
        resources.add(material)
        for (const value of Object.values(material)) {
          if (value?.isTexture) {
            resources.add(value)
            if (value.source?.data?.close) images.add(value.source.data)
          }
        }
      }
    })
  }
  resources.forEach((resource) => resource.dispose())
  images.forEach((image) => image.close())
}

export async function loadSampleModelBuffer() {
  const response = await fetch(SAMPLE_MODEL_PATH)
  if (!response.ok) {
    throw new Error('The bundled sample model could not be loaded.')
  }
  return response.arrayBuffer()
}
