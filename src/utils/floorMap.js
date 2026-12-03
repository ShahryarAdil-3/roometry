// Floor map math helpers.
import {
  getPolygonArea,
  getPolygonPerimeter,
  normalizePolygon,
  rectPolygon,
} from './roomGeometry'

const RULER_STEPS = [0.5, 1, 2, 5, 10, 20, 50, 100]

export const toWorldFromScreen = (point, rect, pixelsPerMeter, view) => ({
  x: view.x + (point.x - rect.left - rect.width / 2) / (pixelsPerMeter * view.zoom),
  z: view.z + (point.y - rect.top - rect.height / 2) / (pixelsPerMeter * view.zoom),
})

export const toScreenFromWorld = (point, rect, pixelsPerMeter, view) => ({
  x: rect.width / 2 + (point.x - view.x) * pixelsPerMeter * view.zoom,
  y: rect.height / 2 + (point.z - view.z) * pixelsPerMeter * view.zoom,
})

export const roundToStep = (value, step) => {
  if (!Number.isFinite(step) || step <= 0) {
    return value
  }

  return Math.round(value / step) * step
}

export const getRoomMetrics = (room) => {
  const vertices = Array.isArray(room.vertices) ? normalizePolygon(room.vertices) : []
  const polygon =
    vertices.length >= 3
      ? vertices
      : rectPolygon(room.x ?? 0, room.z ?? 0, room.width ?? 0, room.depth ?? 0)

  return {
    area: getPolygonArea(polygon),
    perimeter: getPolygonPerimeter(polygon),
  }
}

export const pickRulerStep = (scale) => {
  const targetPx = 80
  for (const step of RULER_STEPS) {
    if (step * scale >= targetPx) {
      return step
    }
  }

  return RULER_STEPS[RULER_STEPS.length - 1]
}
