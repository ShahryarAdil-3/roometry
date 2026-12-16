// Lighting-mode settings and fixture budgets. This module is deliberately free
// of Three.js imports so the store and snapshot validators stay out of the 3D
// bundle; LightingRig can consume temperatureColor as a CSS hex string.
export const DEFAULT_LIGHTING = Object.freeze({
  enabled: false,
  exposure: 1,
  toneMapping: 'aces',
  daylightIntensity: 1,
  daylightColor: '#fff4df',
})

export const TONE_MAPPINGS = Object.freeze(['aces', 'agx', 'neutral'])
export const MAX_FIXTURE_LIGHTS = 8
export const MAX_SHADOW_FIXTURES = 3
export const MAX_FIXTURE_INTENSITY = 200
export const MIN_FIXTURE_TEMPERATURE = 2200
export const MAX_FIXTURE_TEMPERATURE = 6500

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/
const finite = (value) => typeof value === 'number' && Number.isFinite(value)
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

export const sanitizeLighting = (value) => {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  const mapping = TONE_MAPPINGS.includes(raw.toneMapping) ? raw.toneMapping : DEFAULT_LIGHTING.toneMapping
  return {
    enabled: Boolean(raw.enabled),
    exposure: finite(raw.exposure) ? clamp(raw.exposure, 0, 3) : DEFAULT_LIGHTING.exposure,
    toneMapping: mapping,
    daylightIntensity: finite(raw.daylightIntensity) ? clamp(raw.daylightIntensity, 0, 8) : DEFAULT_LIGHTING.daylightIntensity,
    daylightColor: typeof raw.daylightColor === 'string' && HEX_COLOR.test(raw.daylightColor)
      ? raw.daylightColor : DEFAULT_LIGHTING.daylightColor,
  }
}

export const sanitizeFixtureLight = (value, defaults = {}) => {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  const base = defaults && typeof defaults === 'object' ? defaults : {}
  const enabled = raw.enabled === undefined ? (base.enabled === undefined ? true : Boolean(base.enabled)) : Boolean(raw.enabled)
  const rawIntensity = finite(raw.intensity) ? raw.intensity : base.intensity
  const rawTemperature = finite(raw.temperature) ? raw.temperature : base.temperature
  return {
    enabled,
    intensity: Number(clamp(finite(rawIntensity) ? rawIntensity : 40, 0, MAX_FIXTURE_INTENSITY).toFixed(2)),
    temperature: Math.round(clamp(finite(rawTemperature) ? rawTemperature : 2700, MIN_FIXTURE_TEMPERATURE, MAX_FIXTURE_TEMPERATURE)),
  }
}

// Tanner Helland's black-body approximation, good enough for a warm/cool slider.
// Returns a #rrggbb string that THREE.Color and CSS both understand.
export const temperatureColor = (kelvin) => {
  const temp = clamp(finite(kelvin) ? kelvin : 2700, 1000, 40000) / 100
  let red
  let green
  let blue
  if (temp <= 66) {
    red = 255
    green = 99.4708025861 * Math.log(temp) - 161.1195681661
    blue = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307
  } else {
    red = 329.698727446 * Math.pow(temp - 60, -0.1332047592)
    green = 288.1221695283 * Math.pow(temp - 60, -0.0755148492)
    blue = 255
  }
  const channel = (value) => Math.round(clamp(value, 0, 255)).toString(16).padStart(2, '0')
  return `#${channel(red)}${channel(green)}${channel(blue)}`
}

export const getCatalogDefinition = (item, catalog) => {
  if (!item || typeof item.catalogId !== 'string' || !Array.isArray(catalog)) return null
  return catalog.find((entry) => entry && entry.id === item.catalogId) ?? null
}

// Selects at most maxLights active fixtures in stable item order. Only the
// first maxShadows of those also cast shadows, so adding another lamp never
// reshuffles or multiplies the shadow-map budget.
export const selectFixtureLights = (furniture, catalog, maxLights = MAX_FIXTURE_LIGHTS, maxShadows = MAX_SHADOW_FIXTURES) => {
  const limit = Math.max(0, Math.floor(finite(maxLights) ? maxLights : MAX_FIXTURE_LIGHTS))
  const shadowLimit = Math.max(0, Math.floor(finite(maxShadows) ? maxShadows : MAX_SHADOW_FIXTURES))
  const result = []
  for (const item of Array.isArray(furniture) ? furniture : []) {
    if (result.length >= limit) break
    const definition = getCatalogDefinition(item, catalog)
    if (!definition?.light) continue
    const light = sanitizeFixtureLight(item.light, definition.light)
    if (!light.enabled || light.intensity <= 0) continue
    result.push({ item, definition, light, castShadow: result.length < shadowLimit })
  }
  return result
}

// Returns the physical Y coordinate of an item's centre for its mount type.
export const getFixturePlacementHeight = (definition, roomHeight, scale, supportHeight = 0) => {
  const height = finite(scale?.[1]) && scale[1] > 0 ? scale[1] : 0.4
  const room = finite(roomHeight) && roomHeight > height ? roomHeight : Math.max(height, 2.4)
  const support = finite(supportHeight) ? Math.max(0, supportHeight) : 0
  const mount = definition?.light?.mount
  if (mount === 'ceiling') return room - height / 2
  if (mount === 'surface') return clamp(support + height / 2, height / 2, room - height / 2)
  if (mount === 'wall') {
    const fallback = clamp(room * 0.55, height / 2, room - height / 2)
    return support > 0 ? clamp(support + height / 2, height / 2, room - height / 2) : fallback
  }
  return support > 0 ? clamp(support + height / 2, height / 2, room - height / 2) : height / 2
}

// Normalized bulb coordinates in the catalog are relative to the item's final
// physical bounds, with +Y up from the centre of the item.
export const getBulbLocalOffset = (definition, scale) => {
  const bulb = Array.isArray(definition?.light?.bulb) ? definition.light.bulb : [0, 0, 0]
  const sx = finite(scale?.[0]) && scale[0] > 0 ? scale[0] : 0.4
  const sy = finite(scale?.[1]) && scale[1] > 0 ? scale[1] : 0.4
  const sz = finite(scale?.[2]) && scale[2] > 0 ? scale[2] : 0.4
  return [clamp(finite(bulb[0]) ? bulb[0] : 0, -0.5, 0.5) * sx,
    clamp(finite(bulb[1]) ? bulb[1] : 0, -0.5, 0.5) * sy,
    clamp(finite(bulb[2]) ? bulb[2] : 0, -0.5, 0.5) * sz]
}
