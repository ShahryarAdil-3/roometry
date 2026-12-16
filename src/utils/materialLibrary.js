// Local, same-origin material catalog helpers. Legacy saved projects may still
// contain /textures/... paths, but arbitrary URLs are never accepted.
export const DEFAULT_TEXTURE_URL_PREFIXES = ['/materials/', '/textures/']

export const isLocalAssetPath = (value) => {
  if (typeof value !== 'string') return false
  const path = value.trim()
  if (!path.startsWith('/') || path.startsWith('//')) return false
  if (!/^\/[A-Za-z0-9._~\-/]+$/.test(path)) return false
  let decoded = path
  try {
    for (let pass = 0; pass < 3; pass += 1) {
      const next = decodeURIComponent(decoded)
      if (next === decoded) break
      decoded = next
    }
  } catch {
    return false
  }
  if (decoded.includes('\\') || decoded.startsWith('//')) return false
  return decoded.split('/').every((segment) => segment !== '..' && segment !== '.')
}

export const isLocalTextureUrl = (value) =>
  isLocalAssetPath(value) && DEFAULT_TEXTURE_URL_PREFIXES.some((prefix) => value.trim().startsWith(prefix))

const MATERIAL_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/
const finite = (value) => typeof value === 'number' && Number.isFinite(value)
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

export const sanitizeMaterialId = (value) =>
  typeof value === 'string' && MATERIAL_ID.test(value.trim()) ? value.trim() : undefined

export const sanitizeTextureRotation = (value, fallback = 0) => {
  if (!finite(value)) return fallback
  const normalized = ((value % 360) + 360) % 360
  return Number(normalized.toFixed(2))
}

export const sanitizeTextureScale = (value, fallback = 1) =>
  finite(value) ? clamp(value, 0.05, 20) : fallback

// Accept only known material fields; drop remote texture URLs rather than
// rejecting the whole save or snapshot.
export const sanitizeMaterial = (incoming, fallback = {}) => {
  const raw = incoming && typeof incoming === 'object' && !Array.isArray(incoming) ? incoming : {}
  const color = typeof raw.color === 'string' && HEX_COLOR.test(raw.color)
    ? raw.color : (typeof fallback.color === 'string' ? fallback.color : '#ffffff')
  const roughness = finite(raw.roughness) ? clamp(raw.roughness, 0, 1)
    : (finite(fallback.roughness) ? fallback.roughness : 0.85)
  const metalness = finite(raw.metalness) ? clamp(raw.metalness, 0, 1)
    : (finite(fallback.metalness) ? fallback.metalness : 0)
  const hasOwn = (key) => Object.prototype.hasOwnProperty.call(raw, key)
  const materialId = hasOwn('materialId')
    ? sanitizeMaterialId(raw.materialId)
    : sanitizeMaterialId(fallback.materialId)
  const textureUrl = hasOwn('textureUrl')
    ? (typeof raw.textureUrl === 'string' && isLocalTextureUrl(raw.textureUrl) ? raw.textureUrl.trim() : undefined)
    : (typeof fallback.textureUrl === 'string' && isLocalTextureUrl(fallback.textureUrl) ? fallback.textureUrl.trim() : undefined)
  return {
    color,
    roughness,
    metalness,
    ...(materialId ? { materialId } : {}),
    ...(textureUrl ? { textureUrl } : {}),
    textureScale: sanitizeTextureScale(raw.textureScale, sanitizeTextureScale(fallback.textureScale, 1)),
    textureRotation: sanitizeTextureRotation(raw.textureRotation, sanitizeTextureRotation(fallback.textureRotation, 0)),
  }
}

// Patch used by the local catalog picker. An entry with a color override can
// pass it explicitly; otherwise the PBR maps provide the surface colour.
export const materialPatch = (entry) => {
  if (!entry || typeof entry !== 'object') {
    return {
      materialId: undefined, textureUrl: undefined, color: '#ffffff',
      roughness: 0.85, metalness: 0, textureScale: 1, textureRotation: 0,
    }
  }
  const materialId = sanitizeMaterialId(entry.id)
  if (!materialId) return materialPatch(null)
  return {
    materialId,
    textureUrl: undefined,
    color: '#ffffff',
    roughness: finite(entry.roughness) ? clamp(entry.roughness, 0, 1) : 0.85,
    metalness: finite(entry.metalness) ? clamp(entry.metalness, 0, 1) : 0,
    textureScale: 1,
    textureRotation: 0,
  }
}

// Physical UVs are in metres before dividing by the material tile extent, so
// changing wall length changes tiling density instead of stretching a fixed
// repeat. Rotation happens in physical space first (positive = counter-clockwise).
export const physicalUv = (x, y, tileSize = [1, 1], scale = 1, rotation = 0) => {
  const tileX = finite(tileSize?.[0]) && tileSize[0] > 0 ? tileSize[0] : 1
  const tileY = finite(tileSize?.[1]) && tileSize[1] > 0 ? tileSize[1] : 1
  const userScale = finite(scale) && scale > 0 ? scale : 1
  const radians = (finite(rotation) ? rotation : 0) * Math.PI / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const rx = x * cos - y * sin
  const ry = x * sin + y * cos
  return [rx / (tileX * userScale), ry / (tileY * userScale)]
}
