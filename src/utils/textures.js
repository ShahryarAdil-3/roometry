// Preset material collections backed by the bundled local PBR library.
// No remote texture URLs or legacy fake normal-map flags remain here.
const localMaterial = (materialId, color, roughness, metalness = 0) => ({
  materialId,
  color,
  roughness,
  metalness,
  textureScale: 1,
  textureRotation: 0,
})

// Wood tones
const woodTextures = {
  oak: localMaterial('oak-veneer', '#ffffff', 0.5, 0.02),
  pine: localMaterial('coated-pine', '#ffffff', 0.58, 0.01),
  walnut: localMaterial('american-walnut', '#ffffff', 0.42, 0.03),
  maple: localMaterial('white-oak-veneer', '#ffffff', 0.52, 0.02),
  cherry: localMaterial('natural-walnut', '#ffffff', 0.45, 0.03),
}

// Stone and Marble tones
const stoneTextures = {
  marble: localMaterial('cream-marble', '#ffffff', 0.28, 0.04),
  granite: localMaterial('granite-stone', '#ffffff', 0.4, 0.03),
  limestone: localMaterial('irregular-stone', '#ffffff', 0.62, 0),
  slate: localMaterial('mixed-stone', '#ffffff', 0.5, 0.02),
}

// Metal swatches are scalar PBR values rather than image-backed surfaces.
const metalTextures = {
  stainlessSteel: { color: '#c0c0c0', roughness: 0.1, metalness: 0.9 },
  brushedSteel: { color: '#a0a0a0', roughness: 0.3, metalness: 0.8 },
  copper: { color: '#cd7f32', roughness: 0.2, metalness: 0.85 },
  brass: { color: '#b8860b', roughness: 0.3, metalness: 0.8 },
  gold: { color: '#ffd700', roughness: 0.1, metalness: 0.95 },
}

// Fabric swatches (no fabric image maps are bundled).
const fabricTextures = {
  leather: { color: '#4a3a2a', roughness: 0.8, metalness: 0.02 },
  velvet: { color: '#6b4a3e', roughness: 0.9, metalness: 0.01 },
  linen: { color: '#f5f0e8', roughness: 0.95, metalness: 0 },
  cotton: { color: '#ffffff', roughness: 0.95, metalness: 0 },
}

// Floor presets keep their historical labels while pointing at catalog materials.
const floorTextures = {
  hardwood: { ...localMaterial('wood-plank-floor', '#ffffff', 0.42, 0.02) },
  tile: { ...localMaterial('beige-ceramic', '#ffffff', 0.3, 0.04) },
  carpet: { ...localMaterial('clay-plaster', '#ffffff', 0.95, 0) },
  concrete: { ...localMaterial('smooth-concrete', '#ffffff', 0.68, 0.02) },
}

// Wall presets keep their historical labels while pointing at catalog materials.
const wallTextures = {
  drywall: { ...localMaterial('white-plaster', '#ffffff', 0.72, 0) },
  brick: { ...localMaterial('red-brick', '#ffffff', 0.82, 0) },
  wallpaper: { ...localMaterial('woodchip-wallpaper-001', '#ffffff', 0.78, 0) },
  plaster: { ...localMaterial('grey-plaster', '#ffffff', 0.8, 0) },
}

// Glass materials
const glassMaterials = {
  clear: {
    color: '#e0e0e0',
    roughness: 0.05,
    metalness: 0.1,
    transparent: true,
    opacity: 0.5,
  },
  frosted: {
    color: '#f5f5f5',
    roughness: 0.8,
    metalness: 0.05,
    transparent: true,
    opacity: 0.8,
  },
  tinted: {
    color: '#4a5a6a',
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.3,
  },
}

// Paint colors
const paintColors = {
  white: '#ffffff',
  offWhite: '#f5f5f5',
  beige: '#e8e0d6',
  cream: '#f5f0e8',
  lightGray: '#d8d8d8',
  gray: '#a8a8a8',
  darkGray: '#5a5a5a',
  black: '#000000',
  warmWhite: '#f5f0e8',
  sand: '#c4b09a',
  terracotta: '#c07a45',
  rust: '#a8632e',
  coolWhite: '#f0f5f5',
  blueGray: '#8a9ba8',
  slate: '#6b7a8a',
  navy: '#2a3a4a',
  sage: '#8a9a7a',
  olive: '#6b7a4a',
  teal: '#4a7a6b',
  dustyRose: '#a87a6b',
  mauve: '#7a6b8a',
}

// Preset material collections
const materialPresets = {
  modern: {
    name: 'Modern',
    floor: woodTextures.oak,
    walls: paintColors.warmWhite,
    ceiling: paintColors.white,
    furniture: {
      primary: woodTextures.walnut,
      secondary: metalTextures.stainlessSteel,
      fabric: fabricTextures.leather,
    },
  },
  minimalist: {
    name: 'Minimalist',
    floor: floorTextures.concrete,
    walls: paintColors.white,
    ceiling: paintColors.white,
    furniture: {
      primary: woodTextures.maple,
      secondary: metalTextures.brushedSteel,
      fabric: fabricTextures.linen,
    },
  },
  traditional: {
    name: 'Traditional',
    floor: woodTextures.cherry,
    walls: wallTextures.wallpaper,
    ceiling: paintColors.cream,
    furniture: {
      primary: woodTextures.oak,
      secondary: metalTextures.brass,
      fabric: fabricTextures.velvet,
    },
  },
  industrial: {
    name: 'Industrial',
    floor: floorTextures.concrete,
    walls: wallTextures.brick,
    ceiling: paintColors.black,
    furniture: {
      primary: metalTextures.stainlessSteel,
      secondary: woodTextures.pine,
      fabric: fabricTextures.leather,
    },
  },
  scandinavian: {
    name: 'Scandinavian',
    floor: woodTextures.pine,
    walls: paintColors.white,
    ceiling: paintColors.white,
    furniture: {
      primary: woodTextures.maple,
      secondary: metalTextures.brushedSteel,
      fabric: fabricTextures.linen,
    },
  },
}

const getTextureByName = (category, name) => {
  const textures = {
    wood: woodTextures,
    stone: stoneTextures,
    metal: metalTextures,
    fabric: fabricTextures,
    floor: floorTextures,
    wall: wallTextures,
    glass: glassMaterials,
  }
  return textures[category]?.[name] || null
}

const getRandomTexture = (category) => {
  const textures = {
    wood: Object.values(woodTextures),
    stone: Object.values(stoneTextures),
    metal: Object.values(metalTextures),
    fabric: Object.values(fabricTextures),
    floor: Object.values(floorTextures),
    wall: Object.values(wallTextures),
    glass: Object.values(glassMaterials),
  }
  const list = textures[category] || []
  return list[Math.floor(Math.random() * list.length)]
}

const getPreset = (name) => materialPresets[name] || materialPresets.modern

export {
  woodTextures,
  stoneTextures,
  metalTextures,
  fabricTextures,
  floorTextures,
  wallTextures,
  glassMaterials,
  paintColors,
  materialPresets,
  getTextureByName,
  getRandomTexture,
  getPreset,
}
