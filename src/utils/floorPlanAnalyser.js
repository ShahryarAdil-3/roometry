// Floor-plan raster analysis (v2).
//
// The importer works in two stages so that the user can calibrate scale after
// detection:
//   1. analyseFloorPlan(image) finds rooms in *image pixel* space. It is
//      scale-free: walls are found with Otsu thresholding, thin strokes
//      (furniture outlines, text) are removed with a morphological opening,
//      door-sized gaps in wall runs are sealed, and everything that survives is
//      either a room or a furniture mark.
//   2. roomsToMetres(analysis, pixelsPerMetre) converts the pixel rectangles to
//      metres and reports the plan's bounding box. The caller centres the plan
//      on that bounding box, which removes the old offset bug.
//
// The pure pixel helpers are exported so they can be unit-tested without a DOM
// image element.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

export function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const objectUrl = typeof source === 'string' ? null : URL.createObjectURL(source)

    const releaseObjectUrl = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }

    image.onload = () => {
      releaseObjectUrl()
      if (!image.naturalWidth || !image.naturalHeight) {
        reject(new Error('The image has no readable dimensions.'))
        return
      }
      resolve(image)
    }
    image.onerror = () => {
      releaseObjectUrl()
      reject(new Error('Could not load this image. Try a PNG or JPEG file.'))
    }
    image.src = objectUrl ?? source
  })
}

function scaleToCanvas(image, maxDimension = 1400) {
  const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight))
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Image analysis is not supported by this browser.')
  context.drawImage(image, 0, 0, width, height)
  return { canvas, context, scale }
}

// Otsu's method: pick the luminance threshold that maximises between-class
// variance. Works well on plans that are mostly light paper with dark ink.
export function otsuThreshold(histogram, totalPixels) {
  const total = totalPixels ?? histogram.reduce((sum, count) => sum + count, 0)
  if (!total) return 128

  let sumAll = 0
  for (let level = 0; level < 256; level += 1) sumAll += level * histogram[level]

  let sumBackground = 0
  let weightBackground = 0
  let bestVariance = -1
  let bestThreshold = 128

  for (let level = 0; level < 256; level += 1) {
    weightBackground += histogram[level]
    if (!weightBackground) continue
    const weightForeground = total - weightBackground
    if (!weightForeground) break

    sumBackground += level * histogram[level]
    const meanBackground = sumBackground / weightBackground
    const meanForeground = (sumAll - sumBackground) / weightForeground
    const variance = weightBackground * weightForeground * (meanBackground - meanForeground) ** 2

    if (variance > bestVariance) {
      bestVariance = variance
      bestThreshold = level
    }
  }

  return bestThreshold
}

export function grayscalePixels(imageData) {
  const { data, width, height } = imageData
  const gray = new Uint8Array(width * height)
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4
    // Transparent pixels are background, never walls.
    if (data[offset + 3] < 128) {
      gray[index] = 255
      continue
    }
    gray[index] = Math.round(
      data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114,
    )
  }
  return gray
}

export function luminanceHistogram(gray) {
  const histogram = new Uint32Array(256)
  for (let index = 0; index < gray.length; index += 1) histogram[gray[index]] += 1
  return histogram
}

export function buildDarkMask(gray, threshold) {
  const mask = new Uint8Array(gray.length)
  for (let index = 0; index < gray.length; index += 1) {
    mask[index] = gray[index] <= threshold ? 1 : 0
  }
  return mask
}

function filterBinary(mask, width, height, radius, mode) {
  if (radius <= 0) return new Uint8Array(mask)
  const horizontal = new Uint8Array(mask.length)
  const output = new Uint8Array(mask.length)
  const want = mode === 'dilate' ? 1 : 2 * radius + 1

  for (let y = 0; y < height; y += 1) {
    const row = y * width
    let count = 0
    for (let x = -radius; x <= radius; x += 1) {
      if (x >= 0 && x < width && mask[row + x]) count += 1
    }
    for (let x = 0; x < width; x += 1) {
      if (mode === 'dilate' ? count > 0 : count === want) horizontal[row + x] = 1
      const leaving = x - radius
      const entering = x + radius + 1
      if (leaving >= 0 && leaving < width && mask[row + leaving]) count -= 1
      if (entering >= 0 && entering < width && mask[row + entering]) count += 1
    }
  }

  for (let x = 0; x < width; x += 1) {
    let count = 0
    for (let y = -radius; y <= radius; y += 1) {
      if (y >= 0 && y < height && horizontal[y * width + x]) count += 1
    }
    for (let y = 0; y < height; y += 1) {
      if (mode === 'dilate' ? count > 0 : count === want) output[y * width + x] = 1
      const leaving = y - radius
      const entering = y + radius + 1
      if (leaving >= 0 && leaving < height && horizontal[leaving * width + x]) count -= 1
      if (entering >= 0 && entering < height && horizontal[entering * width + x]) count += 1
    }
  }

  return output
}

export const erodeMask = (mask, width, height, radius) =>
  filterBinary(mask, width, height, radius, 'erode')

export const dilateMask = (mask, width, height, radius) =>
  filterBinary(mask, width, height, radius, 'dilate')

// Morphological opening: removes strokes thinner than roughly 2*radius + 1
// pixels (text glyphs, furniture line art) while keeping thick wall strokes.
export const openMask = (mask, width, height, radius) =>
  dilateMask(erodeMask(mask, width, height, radius), width, height, radius)

// Morphological closing: bridges hairline cracks in a wall stroke.
export const closeMask = (mask, width, height, radius) =>
  erodeMask(dilateMask(mask, width, height, radius), width, height, radius)

function hasWallRun(mask, width, height, x, y, dx, dy, length) {
  for (let step = 1; step <= length; step += 1) {
    const nextX = x + dx * step
    const nextY = y + dy * step
    if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) return false
    if (!mask[nextY * width + nextX]) return false
  }
  return true
}

// Directional closing for door gaps: a gap in a horizontal or vertical wall run
// is filled when both sides continue as walls. Unlike a square closing this
// never fills the inside of a room or a wide open-plan opening.
export function sealWallGaps(mask, width, height, maxGap) {
  const horizontal = new Uint8Array(mask)
  // Both sides of a door gap must be a real wall jamb, not a text glyph or a
  // furniture outline that happens to sit near a wall. At 1.2 m door widths
  // this requires roughly 0.2-0.3 m of wall on each side.
  const minRun = Math.max(4, Math.min(8, Math.round(maxGap / 4)))

  for (let y = 0; y < height; y += 1) {
    let gapStart = -1
    for (let x = 0; x <= width; x += 1) {
      const isWall = x < width && mask[y * width + x]
      if (isWall) {
        if (gapStart >= 0) {
          const gapLength = x - gapStart
          const left = gapStart - 1
          if (
            gapLength <= maxGap &&
            hasWallRun(mask, width, height, left, y, -1, 0, minRun) &&
            hasWallRun(mask, width, height, x, y, 1, 0, minRun)
          ) {
            horizontal.fill(1, y * width + gapStart, y * width + x)
          }
        }
        gapStart = -1
      } else if (gapStart < 0 && x < width) {
        gapStart = x
      }
    }
  }

  const output = new Uint8Array(horizontal)
  for (let x = 0; x < width; x += 1) {
    let gapStart = -1
    for (let y = 0; y <= height; y += 1) {
      const isWall = y < height && horizontal[y * width + x]
      if (isWall) {
        if (gapStart >= 0) {
          const gapLength = y - gapStart
          const top = gapStart - 1
          if (
            gapLength <= maxGap &&
            hasWallRun(horizontal, width, height, x, top, 0, -1, minRun) &&
            hasWallRun(horizontal, width, height, x, y, 0, 1, minRun)
          ) {
            for (let fillY = gapStart; fillY < y; fillY += 1) {
              output[fillY * width + x] = 1
            }
          }
        }
        gapStart = -1
      } else if (gapStart < 0 && y < height) {
        gapStart = y
      }
    }
  }

  return output
}

// Union-find connected components (4-connectivity).
export function connectedComponents(mask, width, height) {
  const labels = new Int32Array(width * height)
  const parent = [0]
  let nextLabel = 1

  const find = (label) => {
    let root = label
    while (parent[root] !== root) root = parent[root]
    while (parent[label] !== label) {
      const next = parent[label]
      parent[label] = root
      label = next
    }
    return root
  }

  const union = (a, b) => {
    const rootA = find(a)
    const rootB = find(b)
    if (rootA !== rootB) parent[rootB] = rootA
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x
      if (!mask[index]) continue
      const left = x > 0 ? labels[index - 1] : 0
      const top = y > 0 ? labels[index - width] : 0

      if (!left && !top) {
        labels[index] = nextLabel
        parent[nextLabel] = nextLabel
        nextLabel += 1
      } else if (left && top) {
        labels[index] = Math.min(left, top)
        union(left, top)
      } else {
        labels[index] = left || top
      }
    }
  }

  for (let index = 0; index < labels.length; index += 1) {
    if (labels[index]) labels[index] = find(labels[index])
  }

  return labels
}

function collectRegions(labels, width, height) {
  const regions = new Map()

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const label = labels[y * width + x]
      if (!label) continue
      let region = regions.get(label)
      if (!region) {
        region = {
          label,
          minX: x,
          minY: y,
          maxX: x,
          maxY: y,
          area: 0,
          touchesBorder: false,
        }
        regions.set(label, region)
      }
      if (x < region.minX) region.minX = x
      if (y < region.minY) region.minY = y
      if (x > region.maxX) region.maxX = x
      if (y > region.maxY) region.maxY = y
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        region.touchesBorder = true
      }
      region.area += 1
    }
  }

  return [...regions.values()]
}

// Pure pixel-space analysis. Returns rectangles in the coordinate space of the
// supplied ImageData.
export function analysePixels(imageData, {
  threshold,
  detailFilter,
  assumedPlanWidthM = 12,
  maxDoorWidthM = 1.2,
  minRoomAreaRatio = 0.01,
  minRoomSideRatio = 0.05,
  maxRectFillRatio = 0.2,
  classifyFurniture = true,
} = {}) {
  const { width, height } = imageData
  const gray = grayscalePixels(imageData)
  const autoThreshold = otsuThreshold(luminanceHistogram(gray))
  const usedThreshold = Number.isFinite(threshold) ? threshold : autoThreshold
  const rawWalls = buildDarkMask(gray, usedThreshold)

  const defaultFilter = clamp(Math.round(Math.min(width, height) / 400), 1, 3)
  const filterRadius = Number.isFinite(detailFilter) ? Math.max(0, detailFilter) : defaultFilter
  const opened = openMask(rawWalls, width, height, filterRadius)
  const closed = closeMask(opened, width, height, 1)

  let minWallX = width
  let minWallY = height
  let maxWallX = -1
  let maxWallY = -1
  let wallPixels = 0
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!closed[y * width + x]) continue
      wallPixels += 1
      if (x < minWallX) minWallX = x
      if (y < minWallY) minWallY = y
      if (x > maxWallX) maxWallX = x
      if (y > maxWallY) maxWallY = y
    }
  }

  const planBounds = wallPixels
    ? { minX: minWallX, minY: minWallY, maxX: maxWallX, maxY: maxWallY }
    : null
  const warnings = []

  if (!planBounds) {
    warnings.push('No wall outlines were found. Increase the contrast or use a cleaner scan.')
    return {
      width,
      height,
      threshold: usedThreshold,
      autoThreshold,
      filterRadius,
      walls: closed,
      planBounds,
      rooms: [],
      furniture: [],
      warnings,
    }
  }

  const planWidthPx = planBounds.maxX - planBounds.minX + 1
  const planHeightPx = planBounds.maxY - planBounds.minY + 1
  const planArea = planWidthPx * planHeightPx

  // A dark plan contains more than walls: solid furniture blocks, outlined
  // fixtures and text. Walls form the large connected structure, while
  // furniture is compact and isolated. Split them here, before gap sealing, so
  // a bed never acts as a wall (hiding floor area) and text cannot split a room.
  const closedLabels = connectedComponents(closed, width, height)
  const closedRegions = collectRegions(closedLabels, width, height)
  const compactThreshold = Math.max(6, Math.round(planWidthPx * 0.02))
  const minFurnitureArea = Math.max(24, planArea * 0.0005)
  const maxFurnitureArea = planArea * 0.08
  const furnitureLabels = new Set()
  const furniture = []

  if (classifyFurniture) {
    for (const region of closedRegions) {
      if (region.touchesBorder) continue
      const itemWidth = region.maxX - region.minX + 1
      const itemDepth = region.maxY - region.minY + 1
      if (region.area < minFurnitureArea || region.area > maxFurnitureArea) continue
      if (Math.min(itemWidth, itemDepth) < compactThreshold) continue
      if (itemWidth > planWidthPx * 0.35 || itemDepth > planHeightPx * 0.35) continue
      furnitureLabels.add(region.label)
      furniture.push({
        minX: region.minX,
        minY: region.minY,
        maxX: region.maxX,
        maxY: region.maxY,
        area: region.area,
      })
    }
  }

  let structureMask = closed
  if (furnitureLabels.size) {
    structureMask = new Uint8Array(closed)
    for (let index = 0; index < structureMask.length; index += 1) {
      if (closed[index] && !furnitureLabels.has(closedLabels[index])) {
        structureMask[index] = 1
      }
    }
  }

  const planWidthM = Math.max(0.5, assumedPlanWidthM)
  const maxDoorWidthPx = (maxDoorWidthM / planWidthM) * width
  const walls = sealWallGaps(structureMask, width, height, Math.max(4, Math.round(maxDoorWidthPx)))

  const minArea = planArea * minRoomAreaRatio
  const minSide = Math.max(8, Math.max(planWidthPx, planHeightPx) * minRoomSideRatio)

  const freeMask = new Uint8Array(walls.length)
  for (let index = 0; index < walls.length; index += 1) {
    freeMask[index] = walls[index] ? 0 : 1
  }

  const labels = connectedComponents(freeMask, width, height)
  const regions = collectRegions(labels, width, height)
  const rooms = []

  for (const region of regions) {
    if (region.touchesBorder || region.area < minArea) continue
    const roomWidth = region.maxX - region.minX + 1
    const roomDepth = region.maxY - region.minY + 1
    if (roomWidth < minSide || roomDepth < minSide) continue
    if (region.area / (roomWidth * roomDepth) < maxRectFillRatio) continue
    rooms.push({
      minX: region.minX,
      minY: region.minY,
      maxX: region.maxX,
      maxY: region.maxY,
      area: region.area,
    })
  }

  rooms.sort((a, b) => {
    const aCenter = a.minY + (a.maxY - a.minY) / 2
    const bCenter = b.minY + (b.maxY - b.minY) / 2
    return Math.abs(aCenter - bCenter) < Math.min(a.maxY - a.minY, b.maxY - b.minY) / 2
      ? a.minX - b.minX
      : aCenter - bCenter
  })

  if (!rooms.length) {
    warnings.push(
      'Wall outlines were found but no enclosed rooms. Check that doors are narrower than the plan width and add margins around the image.',
    )
  }

  return {
    width,
    height,
    threshold: usedThreshold,
    autoThreshold,
    filterRadius,
    walls,
    planBounds,
    rooms,
    furniture,
    warnings,
  }
}

const roundDimension = (value) => Math.round(value * 1000) / 1000

// Analyse an HTMLImageElement. Coordinates are returned in the original image's
// pixel space, even though detection runs on a downscaled copy.
export function analyseFloorPlan(image, options = {}) {
  if (!image?.naturalWidth || !image?.naturalHeight) {
    throw new Error('The image has no readable dimensions.')
  }

  const { canvas, context, scale } = scaleToCanvas(image)
  const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
  const analysis = analysePixels(imageData, options)
  const toOriginal = (rect) => ({
    minX: rect.minX / scale,
    minY: rect.minY / scale,
    maxX: rect.maxX / scale,
    maxY: rect.maxY / scale,
    area: rect.area / (scale * scale),
  })

  return {
    widthPx: image.naturalWidth,
    heightPx: image.naturalHeight,
    scale,
    threshold: analysis.threshold,
    autoThreshold: analysis.autoThreshold,
    filterRadius: analysis.filterRadius,
    roomsPx: analysis.rooms.map(toOriginal),
    furniturePx: analysis.furniture.map(toOriginal),
    planBoundsPx: analysis.planBounds ? toOriginal(analysis.planBounds) : null,
    warnings: analysis.warnings,
  }
}

export function pixelsPerMetreFromPlanWidth(analysis, planWidthM) {
  if (!analysis?.widthPx) throw new Error('Analyse an image first.')
  const width = Number(planWidthM)
  if (!Number.isFinite(width) || width <= 0) {
    throw new Error('Enter a positive plan width in metres.')
  }
  return analysis.widthPx / width
}

export function roomsToMetres(analysis, pixelsPerMetre, {
  defaultHeight = 2.7,
  wallThickness = 0.15,
} = {}) {
  if (!analysis?.widthPx) throw new Error('Analyse an image first.')
  const ppm = Number(pixelsPerMetre)
  if (!Number.isFinite(ppm) || ppm <= 0) {
    throw new Error('Enter a positive image scale in pixels per metre.')
  }

  const rooms = analysis.roomsPx.map((rect) => ({
    x: roundDimension(rect.minX / ppm),
    z: roundDimension(rect.minY / ppm),
    width: roundDimension((rect.maxX - rect.minX) / ppm),
    depth: roundDimension((rect.maxY - rect.minY) / ppm),
    height: defaultHeight,
    wallThickness,
    doors: [],
  }))

  const bounds = analysis.planBoundsPx
    ? {
        x: roundDimension(analysis.planBoundsPx.minX / ppm),
        z: roundDimension(analysis.planBoundsPx.minY / ppm),
        width: roundDimension((analysis.planBoundsPx.maxX - analysis.planBoundsPx.minX) / ppm),
        depth: roundDimension((analysis.planBoundsPx.maxY - analysis.planBoundsPx.minY) / ppm),
      }
    : rooms.reduce(
        (box, room) => ({
          minX: Math.min(box.minX, room.x),
          minZ: Math.min(box.minZ, room.z),
          maxX: Math.max(box.maxX, room.x + room.width),
          maxZ: Math.max(box.maxZ, room.z + room.depth),
        }),
        { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity },
      )

  const normalisedBounds = analysis.planBoundsPx
    ? bounds
    : Number.isFinite(bounds.minX)
      ? {
          x: roundDimension(bounds.minX),
          z: roundDimension(bounds.minZ),
          width: roundDimension(bounds.maxX - bounds.minX),
          depth: roundDimension(bounds.maxZ - bounds.minZ),
        }
      : null

  return {
    rooms,
    planBoundsM: normalisedBounds,
    imageWidthM: roundDimension(analysis.widthPx / ppm),
    imageDepthM: roundDimension(analysis.heightPx / ppm),
    canvasWidthM: roundDimension(analysis.widthPx / ppm),
    canvasDepthM: roundDimension(analysis.heightPx / ppm),
    pixelsPerMetre: ppm,
    furnitureCount: analysis.furniturePx?.length ?? 0,
  }
}

// ── Manual-correction helpers (pure, unit tested) ───────────────────────────

const snap = (value, step) => (step > 0 ? Math.round(value / step) * step : value)

export function moveRoomRect(rect, deltaX, deltaZ, bounds, { snapStep = 0.05 } = {}) {
  const width = bounds?.width ?? Infinity
  const depth = bounds?.depth ?? Infinity
  const x = clamp(rect.x + deltaX, 0, Math.max(0, width - rect.width))
  const z = clamp(rect.z + deltaZ, 0, Math.max(0, depth - rect.depth))
  return {
    ...rect,
    x: roundDimension(snap(x, snapStep)),
    z: roundDimension(snap(z, snapStep)),
  }
}

export function resizeRoomRect(rect, width, depth, bounds, { minSize = 0.5, snapStep = 0.05 } = {}) {
  const maxWidth = Math.max(minSize, (bounds?.width ?? Infinity) - rect.x)
  const maxDepth = Math.max(minSize, (bounds?.depth ?? Infinity) - rect.z)
  return {
    ...rect,
    width: roundDimension(clamp(snap(width, snapStep), minSize, maxWidth)),
    depth: roundDimension(clamp(snap(depth, snapStep), minSize, maxDepth)),
  }
}

export function mergeRoomRects(first, second) {
  const minX = Math.min(first.x, second.x)
  const minZ = Math.min(first.z, second.z)
  const maxX = Math.max(first.x + first.width, second.x + second.width)
  const maxZ = Math.max(first.z + first.depth, second.z + second.depth)
  return {
    ...first,
    x: roundDimension(minX),
    z: roundDimension(minZ),
    width: roundDimension(maxX - minX),
    depth: roundDimension(maxZ - minZ),
  }
}
