// Opening spans in the same coordinate space as the supplied polygon (world or room-local).
import { getPolygonBounds, getPolygonSignedArea, type Point2D } from './roomGeometry'
import type { WallKey } from '../store/useSceneStore'

const EPSILON = 1e-7
const DIRECTIONS: Record<WallKey, Point2D> = {
  north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0],
}

export interface RoomEdge {
  index: number
  start: Point2D
  end: Point2D
  length: number
  ux: number
  uz: number
  nx: number
  nz: number
  midX: number
  midZ: number
  wallKey: WallKey
}

export interface OpeningSegment {
  edge: RoomEdge
  offset: number
  width: number
  start: Point2D
  end: Point2D
}

export interface OpeningRun {
  edge: RoomEdge
  start: Point2D
  end: Point2D
  width: number
}

export const buildRoomEdges = (polygon: Point2D[]): RoomEdge[] => {
  const orientation = getPolygonSignedArea(polygon) >= 0 ? 1 : -1
  return polygon.map((start, index) => {
    const end = polygon[(index + 1) % polygon.length]
    const dx = end[0] - start[0]
    const dz = end[1] - start[1]
    const length = Math.hypot(dx, dz)
    const ux = length > EPSILON ? dx / length : 0
    const uz = length > EPSILON ? dz / length : 0
    const nx = -uz * orientation
    const nz = ux * orientation
    const wallKey: WallKey = Math.abs(nx) >= Math.abs(nz)
      ? nx <= 0 ? 'east' : 'west'
      : nz <= 0 ? 'south' : 'north'
    return { index, start, end, length, ux, uz, nx, nz,
      midX: (start[0] + end[0]) / 2, midZ: (start[1] + end[1]) / 2, wallKey }
  })
}

/**
 * Edge-index offsets are measured from that directed edge's midpoint. Legacy
 * cardinal offsets are measured from the polygon bounds' center, on the extreme
 * matching wall plane. Intersect, never relocate or duplicate, the original span.
 * `segments` cut individual walls; contiguous `runs` draw a single leaf/glazing
 * across editing-only collinear vertices. No run bridges a gap in the outline.
 */
export function getOpeningGeometry(
  opening: { wall: WallKey; edgeIndex?: number; offset: number; width: number },
  polygon: Point2D[],
  edges = buildRoomEdges(polygon),
): { segments: OpeningSegment[]; runs: OpeningRun[] } {
  const segments: OpeningSegment[] = []
  const runs: OpeningRun[] = []
  if (!Number.isFinite(opening.offset) || !Number.isFinite(opening.width) || opening.width <= EPSILON) {
    return { segments, runs }
  }

  const intersect = (edge: RoomEdge, offset: number) => {
    if (edge.length <= EPSILON) return
    const low = Math.max(-edge.length / 2, offset - opening.width / 2)
    const high = Math.min(edge.length / 2, offset + opening.width / 2)
    if (high - low <= EPSILON) return
    segments.push({ edge, offset: (low + high) / 2, width: high - low,
      start: [edge.midX + edge.ux * low, edge.midZ + edge.uz * low],
      end: [edge.midX + edge.ux * high, edge.midZ + edge.uz * high] })
  }

  if (opening.edgeIndex !== undefined) {
    const edge = Number.isInteger(opening.edgeIndex) ? edges[opening.edgeIndex] : undefined
    if (edge) intersect(edge, opening.offset)
    return { segments, runs: segments.map(({ edge, start, end, width }) => ({ edge, start, end, width })) }
  }

  const direction = DIRECTIONS[opening.wall]
  if (!direction) return { segments, runs }
  const candidates = edges.filter((edge) => edge.length > EPSILON &&
    -edge.nx * direction[0] - edge.nz * direction[1] > 1 - EPSILON)
  if (!candidates.length) return { segments, runs }
  const plane = Math.max(...candidates.map((edge) => edge.midX * direction[0] + edge.midZ * direction[1]))
  const bounds = getPolygonBounds(polygon)
  const horizontal = direction[0] === 0
  const point: Point2D = horizontal
    ? [bounds.centerX + opening.offset, plane * direction[1]]
    : [plane * direction[0], bounds.centerZ + opening.offset]

  for (const edge of candidates) {
    if (Math.abs(edge.midX * direction[0] + edge.midZ * direction[1] - plane) <= EPSILON) {
      intersect(edge, (point[0] - edge.midX) * edge.ux + (point[1] - edge.midZ) * edge.uz)
    }
  }

  // Cardinal symbols keep their original lower-coordinate hinge, regardless of winding.
  const axis = horizontal ? 0 : 1
  const ordered = segments.map(({ edge, start, end, width }) => ({ edge, width,
    start: start[axis] <= end[axis] ? start : end,
    end: start[axis] <= end[axis] ? end : start,
  })).sort((a, b) => a.start[axis] - b.start[axis])
  for (const run of ordered) {
    const previous = runs[runs.length - 1]
    if (previous && run.start[axis] <= previous.end[axis] + EPSILON) {
      if (run.end[axis] > previous.end[axis]) previous.end = run.end
      previous.width = previous.end[axis] - previous.start[axis]
    } else {
      runs.push({ ...run })
    }
  }
  return { segments, runs }
}
