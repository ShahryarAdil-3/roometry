// Pure polygon helpers for floor-plan rooms. All coordinates are metres in
// plan space (x right, z down on the 2D canvas).

export type Point2D = [number, number]
export type Polygon = Point2D[]

export interface PolygonBounds {
  x: number
  z: number
  width: number
  depth: number
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  centerX: number
  centerZ: number
}

const EPSILON = 1e-7

const roundCoordinate = (value: number, precision: number) => {
  const factor = 1 / precision
  return Math.round(value * factor) / factor
}

export const rectPolygon = (x: number, z: number, width: number, depth: number): Polygon => [
  [x, z],
  [x + width, z],
  [x + width, z + depth],
  [x, z + depth],
]

export const arePointsEqual = (a: Point2D, b: Point2D, tolerance = 1e-6) =>
  Math.abs(a[0] - b[0]) <= tolerance && Math.abs(a[1] - b[1]) <= tolerance

export const getPolygonSignedArea = (polygon: Polygon) => {
  let area = 0
  for (let index = 0; index < polygon.length; index += 1) {
    const [x1, z1] = polygon[index]
    const [x2, z2] = polygon[(index + 1) % polygon.length]
    area += x1 * z2 - x2 * z1
  }
  return area / 2
}

export const getPolygonArea = (polygon: Polygon) => Math.abs(getPolygonSignedArea(polygon))

export const getPolygonPerimeter = (polygon: Polygon) => {
  if (polygon.length < 2) {
    return 0
  }

  let perimeter = 0
  for (let index = 0; index < polygon.length; index += 1) {
    const [x1, z1] = polygon[index]
    const [x2, z2] = polygon[(index + 1) % polygon.length]
    perimeter += Math.hypot(x2 - x1, z2 - z1)
  }
  return perimeter
}

export const getPolygonBounds = (polygon: Polygon): PolygonBounds => {
  let minX = Number.POSITIVE_INFINITY
  let minZ = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxZ = Number.NEGATIVE_INFINITY

  for (const [x, z] of polygon) {
    minX = Math.min(minX, x)
    minZ = Math.min(minZ, z)
    maxX = Math.max(maxX, x)
    maxZ = Math.max(maxZ, z)
  }

  if (!Number.isFinite(minX)) {
    minX = 0
    minZ = 0
    maxX = 0
    maxZ = 0
  }

  return {
    x: minX,
    z: minZ,
    width: maxX - minX,
    depth: maxZ - minZ,
    minX,
    maxX,
    minZ,
    maxZ,
    centerX: (minX + maxX) / 2,
    centerZ: (minZ + maxZ) / 2,
  }
}

const isCollinear = (previous: Point2D, current: Point2D, next: Point2D) => {
  const cross =
    (current[0] - previous[0]) * (next[1] - current[1]) -
    (current[1] - previous[1]) * (next[0] - current[0])
  const scale =
    Math.hypot(current[0] - previous[0], current[1] - previous[1]) +
    Math.hypot(next[0] - current[0], next[1] - current[1])
  return Math.abs(cross) <= EPSILON * Math.max(1, scale)
}

/**
 * Cleans a vertex ring: finite pairs only, duplicate points removed. Collinear
 * points are kept so an edge can be split and the new corner dragged.
 */
export const normalizePolygon = (vertices: readonly Point2D[], precision = 0.0001): Polygon => {
  const cleaned: Polygon = []

  for (const vertex of vertices) {
    if (!Array.isArray(vertex) || vertex.length < 2) {
      continue
    }
    const x = Number(vertex[0])
    const z = Number(vertex[1])
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      continue
    }
    const point: Point2D = [roundCoordinate(x, precision), roundCoordinate(z, precision)]
    const previous = cleaned[cleaned.length - 1]
    if (previous && arePointsEqual(previous, point, precision / 2)) {
      continue
    }
    cleaned.push(point)
  }

  if (cleaned.length > 1 && arePointsEqual(cleaned[0], cleaned[cleaned.length - 1], precision / 2)) {
    cleaned.pop()
  }

  return cleaned.length >= 3 ? cleaned : []
}

/** Removes points that sit halfway along a straight run. */
export const simplifyPolygon = (vertices: readonly Point2D[], precision = 0.0001): Polygon => {
  const cleaned = [...normalizePolygon(vertices, precision)]

  let changed = true
  while (changed && cleaned.length >= 3) {
    changed = false
    for (let index = 0; index < cleaned.length; index += 1) {
      const previous = cleaned[(index - 1 + cleaned.length) % cleaned.length]
      const current = cleaned[index]
      const next = cleaned[(index + 1) % cleaned.length]
      if (isCollinear(previous, current, next)) {
        cleaned.splice(index, 1)
        changed = true
        break
      }
    }
  }

  return cleaned.length >= 3 ? cleaned : []
}

const orientation = (a: Point2D, b: Point2D, c: Point2D) => {
  const value = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  if (Math.abs(value) <= EPSILON) {
    return 0
  }
  return value > 0 ? 1 : -1
}

const isPointOnSegment = (point: Point2D, a: Point2D, b: Point2D) => {
  if (orientation(a, b, point) !== 0) {
    return false
  }
  return (
    point[0] >= Math.min(a[0], b[0]) - EPSILON &&
    point[0] <= Math.max(a[0], b[0]) + EPSILON &&
    point[1] >= Math.min(a[1], b[1]) - EPSILON &&
    point[1] <= Math.max(a[1], b[1]) + EPSILON
  )
}

/** Segment intersection that counts touching endpoints and collinear overlap. */
export const segmentsIntersect = (
  a1: Point2D,
  a2: Point2D,
  b1: Point2D,
  b2: Point2D,
) => {
  const o1 = orientation(a1, a2, b1)
  const o2 = orientation(a1, a2, b2)
  const o3 = orientation(b1, b2, a1)
  const o4 = orientation(b1, b2, a2)

  if (o1 !== o2 && o3 !== o4) {
    return true
  }

  if (o1 === 0 && isPointOnSegment(b1, a1, a2)) return true
  if (o2 === 0 && isPointOnSegment(b2, a1, a2)) return true
  if (o3 === 0 && isPointOnSegment(a1, b1, b2)) return true
  if (o4 === 0 && isPointOnSegment(a2, b1, b2)) return true

  return false
}

/** True when two segments cross at a single point that is not an endpoint. */
const segmentsCrossProperly = (a1: Point2D, a2: Point2D, b1: Point2D, b2: Point2D) => {
  const o1 = orientation(a1, a2, b1)
  const o2 = orientation(a1, a2, b2)
  const o3 = orientation(b1, b2, a1)
  const o4 = orientation(b1, b2, a2)
  return o1 * o2 < 0 && o3 * o4 < 0
}

export const isSimplePolygon = (polygon: Polygon) => {
  const vertices = normalizePolygon(polygon)
  if (vertices.length < 3) {
    return false
  }
  if (getPolygonArea(vertices) <= EPSILON) {
    return false
  }

  const total = vertices.length
  for (let i = 0; i < total; i += 1) {
    const a1 = vertices[i]
    const a2 = vertices[(i + 1) % total]
    for (let j = i + 1; j < total; j += 1) {
      // Skip adjacent edges: they share a vertex by construction.
      if (j === i || (j + 1) % total === i || (i + 1) % total === j) {
        continue
      }
      const b1 = vertices[j]
      const b2 = vertices[(j + 1) % total]
      if (segmentsIntersect(a1, a2, b1, b2)) {
        return false
      }
    }
  }

  return true
}

const isPointInsidePolygonStrict = (x: number, z: number, polygon: Polygon) => {
  for (let index = 0; index < polygon.length; index += 1) {
    if (isPointOnSegment([x, z], polygon[index], polygon[(index + 1) % polygon.length])) {
      return false
    }
  }
  return isPointInPolygon(x, z, polygon)
}

export const isPointInPolygon = (x: number, z: number, polygon: Polygon) => {
  let inside = false

  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const [xi, zi] = polygon[index]
    const [xj, zj] = polygon[previous]

    if (isPointOnSegment([x, z], polygon[previous], polygon[index])) {
      return true
    }

    const intersects = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi || EPSILON) + xi
    if (intersects) {
      inside = !inside
    }
  }

  return inside
}

const polygonsHaveSameOutline = (a: Polygon, b: Polygon) => {
  // Ignore edge-split editing vertices only for comparison; never mutate the rings.
  const outlineA = simplifyPolygon(a, EPSILON)
  const outlineB = simplifyPolygon(b, EPSILON)
  return (
    outlineA.length >= 3 &&
    outlineA.length === outlineB.length &&
    outlineA.every((point) => outlineB.some((other) => arePointsEqual(point, other))) &&
    Math.abs(getPolygonArea(outlineA) - getPolygonArea(outlineB)) <= EPSILON
  )
}

const polygonsShareEdge = (a1: Point2D, a2: Point2D, b1: Point2D, b2: Point2D) => {
  const sharedPoints = [a1, a2].filter(
    (point) => arePointsEqual(point, b1) || arePointsEqual(point, b2),
  )
  return sharedPoints.length >= 1
}

export const polygonsOverlap = (a: Polygon, b: Polygon) => {
  if (a.length < 3 || b.length < 3) {
    return false
  }

  const boundsA = getPolygonBounds(a)
  const boundsB = getPolygonBounds(b)
  const separated =
    boundsA.maxX <= boundsB.minX + EPSILON ||
    boundsB.maxX <= boundsA.minX + EPSILON ||
    boundsA.maxZ <= boundsB.minZ + EPSILON ||
    boundsB.maxZ <= boundsA.minZ + EPSILON
  if (separated) {
    return false
  }

  if (polygonsHaveSameOutline(a, b)) {
    return true
  }

  if (a.some(([x, z]) => isPointInsidePolygonStrict(x, z, b))) {
    return true
  }
  if (b.some(([x, z]) => isPointInsidePolygonStrict(x, z, a))) {
    return true
  }

  for (let i = 0; i < a.length; i += 1) {
    const a1 = a[i]
    const a2 = a[(i + 1) % a.length]
    for (let j = 0; j < b.length; j += 1) {
      const b1 = b[j]
      const b2 = b[(j + 1) % b.length]
      if (polygonsShareEdge(a1, a2, b1, b2)) {
        continue
      }
      if (segmentsCrossProperly(a1, a2, b1, b2)) {
        return true
      }
    }
  }

  // A concave polygon can be split by another without any vertex landing
  // inside it; sampling edge midpoints catches that case.
  const midpointInside = (polygon: Polygon, other: Polygon) =>
    polygon.some((point, index) => {
      const next = polygon[(index + 1) % polygon.length]
      const midX = (point[0] + next[0]) / 2
      const midZ = (point[1] + next[1]) / 2
      return isPointInsidePolygonStrict(midX, midZ, other)
    })

  return midpointInside(a, b) || midpointInside(b, a)
}

export const translatePolygon = (polygon: Polygon, dx: number, dz: number): Polygon =>
  polygon.map(([x, z]) => [x + dx, z + dz] as Point2D)

/** True for a four-corner rectangle whose sides follow the plan axes. */
export const isAxisAlignedRectangle = (polygon: Polygon) => {
  const vertices = normalizePolygon(polygon)
  if (vertices.length !== 4 || getPolygonArea(vertices) <= EPSILON) {
    return false
  }

  return vertices.every((point, index) => {
    const next = vertices[(index + 1) % vertices.length]
    const dx = Math.abs(next[0] - point[0])
    const dz = Math.abs(next[1] - point[1])
    return (dx <= 1e-5) !== (dz <= 1e-5)
  })
}

export const scalePolygon = (
  polygon: Polygon,
  anchorX: number,
  anchorZ: number,
  scaleX: number,
  scaleZ: number,
): Polygon =>
  polygon.map(
    ([x, z]) =>
      [anchorX + (x - anchorX) * scaleX, anchorZ + (z - anchorZ) * scaleZ] as Point2D,
  )

export const rotatePoint = (
  x: number,
  z: number,
  centerX: number,
  centerZ: number,
  angle: number,
): Point2D => {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const dx = x - centerX
  const dz = z - centerZ
  return [centerX + dx * cos - dz * sin, centerZ + dx * sin + dz * cos]
}

export const getFootprintCorners = (
  centerX: number,
  centerZ: number,
  halfX: number,
  halfZ: number,
  rotation: number,
): Polygon => {
  const cos = Math.cos(rotation)
  const sin = Math.sin(rotation)
  const corners: Polygon = [
    [-halfX, -halfZ],
    [halfX, -halfZ],
    [halfX, halfZ],
    [-halfX, halfZ],
  ]

  // Match Three.js rotation about +Y (the plan's second coordinate is world Z).
  return corners.map(
    ([x, z]) => [centerX + x * cos + z * sin, centerZ - x * sin + z * cos] as Point2D,
  )
}

export const isFootprintInsidePolygon = (
  center: Point2D,
  halfX: number,
  halfZ: number,
  rotation: number,
  polygon: Polygon,
) => {
  if (!isPointInPolygon(center[0], center[1], polygon)) {
    return false
  }

  const corners = getFootprintCorners(center[0], center[1], halfX, halfZ, rotation)
  for (const corner of corners) {
    if (!isPointInPolygon(corner[0], corner[1], polygon)) {
      return false
    }
  }

  // A concave notch can enter through a vertex without a proper edge crossing.
  if (polygon.some(([x, z]) => isPointInsidePolygonStrict(x, z, corners))) {
    return false
  }

  for (let index = 0; index < corners.length; index += 1) {
    const a1 = corners[index]
    const a2 = corners[(index + 1) % corners.length]
    for (let edge = 0; edge < polygon.length; edge += 1) {
      const b1 = polygon[edge]
      const b2 = polygon[(edge + 1) % polygon.length]
      if (segmentsCrossProperly(a1, a2, b1, b2)) {
        return false
      }
    }
  }

  return true
}

export const getPolygonCentroid = (polygon: Polygon): Point2D => {
  const area = getPolygonSignedArea(polygon)
  if (Math.abs(area) <= EPSILON) {
    const bounds = getPolygonBounds(polygon)
    return [bounds.centerX, bounds.centerZ]
  }

  let x = 0
  let z = 0
  for (let index = 0; index < polygon.length; index += 1) {
    const [x1, z1] = polygon[index]
    const [x2, z2] = polygon[(index + 1) % polygon.length]
    const cross = x1 * z2 - x2 * z1
    x += (x1 + x2) * cross
    z += (z1 + z2) * cross
  }

  return [x / (6 * area), z / (6 * area)]
}

/** A guaranteed-interior anchor, used before pushing furniture into a room. */
export const findInteriorPoint = (polygon: Polygon): Point2D => {
  const bounds = getPolygonBounds(polygon)
  const centroid = getPolygonCentroid(polygon)
  if (isPointInPolygon(centroid[0], centroid[1], polygon)) {
    return centroid
  }

  const average: Point2D = [
    polygon.reduce((sum, [x]) => sum + x, 0) / polygon.length,
    polygon.reduce((sum, [, z]) => sum + z, 0) / polygon.length,
  ]
  if (isPointInPolygon(average[0], average[1], polygon)) {
    return average
  }

  const steps = 24
  for (let row = 0; row < steps; row += 1) {
    for (let column = 0; column < steps; column += 1) {
      const x = bounds.minX + ((column + 0.5) / steps) * bounds.width
      const z = bounds.minZ + ((row + 0.5) / steps) * bounds.depth
      if (isPointInPolygon(x, z, polygon)) {
        return [x, z]
      }
    }
  }

  return [bounds.centerX, bounds.centerZ]
}

/** Best-effort, bounded search for a whole-footprint anchor, not just an interior point. */
const findFittingFootprintAnchor = (
  target: Point2D,
  halfX: number,
  halfZ: number,
  rotation: number,
  polygon: Polygon,
): Point2D | null => {
  const bounds = getPolygonBounds(polygon)
  const offsets = getFootprintCorners(0, 0, halfX, halfZ, rotation)
  const footprintBounds = getPolygonBounds(offsets)
  const minX = bounds.minX - footprintBounds.minX
  const maxX = bounds.maxX - footprintBounds.maxX
  const minZ = bounds.minZ - footprintBounds.minZ
  const maxZ = bounds.maxZ - footprintBounds.maxZ
  if (minX > maxX + EPSILON || minZ > maxZ + EPSILON) {
    return null
  }

  const fits = (point: Point2D) =>
    point[0] >= minX - EPSILON && point[0] <= maxX + EPSILON &&
    point[1] >= minZ - EPSILON && point[1] <= maxZ + EPSILON &&
    isFootprintInsidePolygon(point, halfX, halfZ, rotation, polygon)

  const boundedTarget: Point2D = [
    Math.max(minX, Math.min(maxX, target[0])),
    Math.max(minZ, Math.min(maxZ, target[1])),
  ]
  if (fits(boundedTarget)) return boundedTarget

  // Boundary-aligned candidates catch exact fits a grid misses; sample at most 64 edges.
  const edgeStride = Math.max(1, Math.ceil(polygon.length / 64))
  for (let index = 0; index < polygon.length; index += edgeStride) {
    const a = polygon[index]
    const b = polygon[(index + 1) % polygon.length]
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const lengthSquared = dx * dx + dz * dz
    for (const [offsetX, offsetZ] of offsets) {
      const projection = lengthSquared > EPSILON * EPSILON
        ? ((target[0] + offsetX - a[0]) * dx + (target[1] + offsetZ - a[1]) * dz) / lengthSquared
        : 0
      for (const ratio of [Math.max(0, Math.min(1, projection)), 0, 0.5]) {
        const candidate: Point2D = [a[0] + ratio * dx - offsetX, a[1] + ratio * dz - offsetZ]
        if (fits(candidate)) return candidate
      }
    }
  }

  // Search the feasible center bounds, including their boundary for exact fits.
  const steps = 24
  for (let row = 0; row <= steps; row += 1) {
    for (let column = 0; column <= steps; column += 1) {
      const candidate: Point2D = [
        minX + (column / steps) * (maxX - minX),
        minZ + (row / steps) * (maxZ - minZ),
      ]
      if (fits(candidate)) return candidate
    }
  }

  return null
}

// Bounded search can fail: revalidate the returned point before accepting placement.
export const clampFootprintToPolygon = (
  target: Point2D,
  halfX: number,
  halfZ: number,
  rotation: number,
  polygon: Polygon,
  anchor?: Point2D,
): Point2D => {
  if (isFootprintInsidePolygon(target, halfX, halfZ, rotation, polygon)) {
    return target
  }
  let start = anchor ?? findInteriorPoint(polygon)
  if (!isFootprintInsidePolygon(start, halfX, halfZ, rotation, polygon)) {
    const fittingAnchor = findFittingFootprintAnchor(target, halfX, halfZ, rotation, polygon)
    if (!fittingAnchor) return start
    start = fittingAnchor
  }

  let low = 0
  let high = 1
  let best = start
  for (let iteration = 0; iteration < 26; iteration += 1) {
    const ratio = (low + high) / 2
    const candidate: Point2D = [
      start[0] + (target[0] - start[0]) * ratio,
      start[1] + (target[1] - start[1]) * ratio,
    ]
    if (isFootprintInsidePolygon(candidate, halfX, halfZ, rotation, polygon)) {
      best = candidate
      low = ratio
    } else {
      high = ratio
    }
  }

  return best
}

export const convexHull = (points: readonly Point2D[]): Polygon => {
  const sorted = [...points].sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]))
  if (sorted.length <= 2) {
    return sorted
  }

  const cross = (o: Point2D, a: Point2D, b: Point2D) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

  const lower: Polygon = []
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) {
      lower.pop()
    }
    lower.push(point)
  }

  const upper: Polygon = []
  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    const point = sorted[index]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) {
      upper.pop()
    }
    upper.push(point)
  }

  upper.pop()
  lower.pop()
  return lower.concat(upper)
}
