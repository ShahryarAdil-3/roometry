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
  const box = new THREE.Box3().setFromObject(scene)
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

export function parseGlb(arrayBuffer) {
  return new Promise((resolve, reject) => {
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
  let gltf
  try {
    gltf = await parseGlb(arrayBuffer)
  } catch {
    throw new Error('This file is not a valid .glb model.')
  }
  const metrics = prepareModelScene(gltf.scene)
  return {
    meshCount: metrics.meshCount,
    maxDimension: metrics.maxDimension,
    size: metrics.size,
  }
}

export async function loadSampleModelBuffer() {
  const response = await fetch(SAMPLE_MODEL_PATH)
  if (!response.ok) {
    throw new Error('The bundled sample model could not be loaded.')
  }
  return response.arrayBuffer()
}
