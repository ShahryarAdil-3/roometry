import { expect, test } from '@playwright/test'
import type { Point2D } from '../src/utils/roomGeometry'

const SQUARE: Point2D[] = [[0, 0], [4, 0], [4, 4], [0, 4]]
const L_SHAPE: Point2D[] = [[0, 0], [6, 0], [6, 3], [3, 3], [3, 6], [0, 6]]

test.beforeEach(async ({ page }) => {
  // Keep real Vite-served geometry imports, but avoid app state and HMR navigation
  // from unrelated editor/store changes in the shared worktree.
  await page.route('**/geometry-test-harness', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Geometry regressions</title>',
  }))
  await page.goto('/geometry-test-harness')
})

test('accepts wall-contact footprints but rejects footprints beyond the wall', async ({ page }) => {
  const result = await page.evaluate(async (square) => {
    const geometryPath = '/src/utils/roomGeometry.ts'
    const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
    return {
      wall: geometry.isFootprintInsidePolygon([0.5, 2], 0.5, 0.5, 0, square),
      corner: geometry.isFootprintInsidePolygon([0.5, 0.5], 0.5, 0.5, 0, square),
      exact: geometry.isFootprintInsidePolygon([2, 2], 2, 2, 0, square),
      outside: geometry.isFootprintInsidePolygon([0.49, 2], 0.5, 0.5, 0, square),
    }
  }, SQUARE)

  expect(result).toEqual({ wall: true, corner: true, exact: true, outside: false })
})

test('detects coincident outlines without removing editable split vertices', async ({ page }) => {
  const result = await page.evaluate(async (square) => {
    const geometryPath = '/src/utils/roomGeometry.ts'
    const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
    const split: [number, number][] = [[0, 0], [2, 0], [4, 0], [4, 4], [0, 4]]
    const otherSplit: [number, number][] = [[4, 4], [4, 2], [4, 0], [0, 0], [0, 4]]
    return {
      forward: geometry.polygonsOverlap(square, split),
      backward: geometry.polygonsOverlap(split, square),
      differentSplits: geometry.polygonsOverlap(split, otherSplit),
      reversed: geometry.polygonsOverlap(square, [...split].reverse()),
      split,
      normalized: geometry.normalizePolygon(split),
    }
  }, SQUARE)

  expect(result.forward).toBe(true)
  expect(result.backward).toBe(true)
  expect(result.differentSplits).toBe(true)
  expect(result.reversed).toBe(true)
  expect(result.split).toEqual([[0, 0], [2, 0], [4, 0], [4, 4], [0, 4]])
  expect(result.normalized).toEqual(result.split)
})

test('allows shared edges and point contact while rejecting real room overlap', async ({ page }) => {
  const result = await page.evaluate(async (square) => {
    const geometryPath = '/src/utils/roomGeometry.ts'
    const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
    return {
      sharedEdge: geometry.polygonsOverlap(square, [[4, 0], [8, 0], [8, 4], [4, 4], [4, 2]]),
      sharedDiagonal: geometry.polygonsOverlap([[0, 0], [4, 4], [0, 4]], [[0, 0], [4, 0], [4, 4]]),
      pointContact: geometry.polygonsOverlap(square, [[4, 2], [5, 1], [5, 3]]),
      crossing: geometry.polygonsOverlap(square, [[-1, 1], [5, 1], [5, 2], [-1, 2]]),
      contained: geometry.polygonsOverlap(square, [[1, 1], [2, 1], [2, 2], [1, 2]]),
    }
  }, SQUARE)

  expect(result).toEqual({
    sharedEdge: false, sharedDiagonal: false, pointContact: false, crossing: true, contained: true,
  })
})

for (const fixture of [
  {
    name: 'positive quarter turn', rotation: Math.PI / 2,
    corners: [[1.7, 4], [1.7, 2], [2.3, 2], [2.3, 4]],
  },
  {
    name: 'negative quarter turn', rotation: -Math.PI / 2,
    corners: [[2.3, 2], [2.3, 4], [1.7, 4], [1.7, 2]],
  },
  {
    name: 'positive diagonal turn', rotation: Math.PI / 4,
    corners: [
      [1.0807611845, 3.4949747468], [2.4949747468, 2.0807611845],
      [2.9192388155, 2.5050252532], [1.5050252532, 3.9192388155],
    ],
  },
]) {
  test(`uses Three.js rotationY for literal corners: ${fixture.name}`, async ({ page }) => {
    const corners = await page.evaluate(async (rotation) => {
      const geometryPath = '/src/utils/roomGeometry.ts'
      const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
      return geometry.getFootprintCorners(2, 3, 1, 0.3, rotation)
    }, fixture.rotation)

    expect(corners).toHaveLength(4)
    corners.forEach((corner, index) => {
      expect(corner[0]).toBeCloseTo(fixture.corners[index][0], 8)
      expect(corner[1]).toBeCloseTo(fixture.corners[index][1], 8)
    })
  })
}

test('rejects the rendered positive-yaw footprint that crosses a diagonal room wall', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const geometryPath = '/src/utils/roomGeometry.ts'
    const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
    const triangle: [number, number][] = [[0, 0], [6, 6], [0, 6]]
    return {
      positive: geometry.isFootprintInsidePolygon([2, 3], 1, 0.3, Math.PI / 4, triangle),
      negative: geometry.isFootprintInsidePolygon([2, 3], 1, 0.3, -Math.PI / 4, triangle),
    }
  })

  expect(result).toEqual({ positive: false, negative: true })
})

for (const anchor of [undefined, [2.5, 2.5] as Point2D, [5, 5] as Point2D]) {
  test(`finds a fitting L-room anchor when ${anchor ? `supplied anchor ${anchor}` : 'centroid'} cannot fit`, async ({ page }) => {
    const result = await page.evaluate(async ({ polygon, anchor }) => {
      const geometryPath = '/src/utils/roomGeometry.ts'
      const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
      const clamped = geometry.clampFootprintToPolygon([5, 5], 1.4, 1, 0, polygon, anchor)
      return {
        clamped,
        fits: geometry.isFootprintInsidePolygon(clamped, 1.4, 1, 0, polygon),
      }
    }, { polygon: L_SHAPE, anchor })

    expect(result.fits).toBe(true)
    // Independently check the axis-aligned footprint against the two L-room arms.
    const [x, z] = result.clamped
    expect(x).toBeGreaterThanOrEqual(1.4 - 1e-6)
    expect(x).toBeLessThanOrEqual(4.6 + 1e-6)
    expect(z).toBeGreaterThanOrEqual(1 - 1e-6)
    expect(z).toBeLessThanOrEqual(5 + 1e-6)
    expect(x <= 1.6 + 1e-6 || z <= 2 + 1e-6).toBe(true)
  })
}

test('finds a boundary-aligned fit in a narrow concave arm', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const geometryPath = '/src/utils/roomGeometry.ts'
    const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
    const polygon: [number, number][] = [[0, 0], [20, 0], [20, 2], [2, 2], [2, 20], [0, 20]]
    const clamped = geometry.clampFootprintToPolygon([10, 10], 3, 1, 0, polygon)
    return { clamped, fits: geometry.isFootprintInsidePolygon(clamped, 3, 1, 0, polygon) }
  })

  expect(result.fits).toBe(true)
  expect(result.clamped[0]).toBeGreaterThanOrEqual(3 - 1e-6)
  expect(result.clamped[0]).toBeLessThanOrEqual(17 + 1e-6)
  expect(result.clamped[1]).toBeCloseTo(1, 6)
})

test('rejects a footprint bridging a notch even when intersections land on room vertices', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const geometryPath = '/src/utils/roomGeometry.ts'
    const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
    const notched: [number, number][] = [
      [0, 0], [8, 0], [8, 6], [6, 6], [6, 4], [5, 3], [4, 4], [4, 6], [0, 6],
    ]
    return {
      throughVertices: geometry.isFootprintInsidePolygon([4, 2.5], 3, 1.5, 0, notched),
      throughEdges: geometry.isFootprintInsidePolygon([4, 2.5], 3, 1, 0, notched),
      belowNotch: geometry.isFootprintInsidePolygon([4, 2], 3, 1, 0, notched),
    }
  })

  expect(result).toEqual({ throughVertices: false, throughEdges: false, belowNotch: true })
})

test('preserves valid targets and requires revalidation when no footprint can fit', async ({ page }) => {
  const result = await page.evaluate(async (square) => {
    const geometryPath = '/src/utils/roomGeometry.ts'
    const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
    const impossible = geometry.clampFootprintToPolygon([5, 5], 3, 3, 0, square)
    return {
      valid: geometry.clampFootprintToPolygon([1, 2], 0.5, 0.5, 0, square, [9, 9]),
      fromAnchor: geometry.clampFootprintToPolygon([5, 2], 0.5, 0.5, 0, square, [2, 2]),
      impossible,
      impossibleFits: geometry.isFootprintInsidePolygon(impossible, 3, 3, 0, square),
    }
  }, SQUARE)

  expect(result.valid).toEqual([1, 2])
  expect(result.fromAnchor[0]).toBeCloseTo(3.5, 6)
  expect(result.fromAnchor[1]).toBe(2)
  expect(result.impossible).toHaveLength(2)
  expect(result.impossible.every(Number.isFinite)).toBe(true)
  expect(result.impossibleFits).toBe(false)
})
