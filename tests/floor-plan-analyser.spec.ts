import { expect, test } from '@playwright/test'
import { createFurnishedPlanBase64 } from './helpers/furnishedPlan'

test('detects rooms, seals door gaps and classifies furniture', async ({ page }) => {
  await page.goto('/')
  const base64 = await createFurnishedPlanBase64(page)

  const result = await page.evaluate(async (encoded) => {
    const analyserPath = '/src/utils/floorPlanAnalyser.js'
    const analyser = await import(analyserPath)
    const image = new Image()
    image.src = `data:image/png;base64,${encoded}`
    await image.decode()

    const analysis = analyser.analyseFloorPlan(image, { assumedPlanWidthM: 12 })
    const ppm = analyser.pixelsPerMetreFromPlanWidth(analysis, 12)
    const converted = analyser.roomsToMetres(analysis, ppm)
    return {
      roomsPx: analysis.roomsPx,
      furniturePx: analysis.furniturePx,
      warnings: analysis.warnings,
      threshold: analysis.threshold,
      planBoundsPx: analysis.planBoundsPx,
      converted,
    }
  }, base64)

  expect(result.warnings).toEqual([])
  expect(result.roomsPx).toHaveLength(3)
  expect(result.roomsPx).toEqual(expect.arrayContaining([
    expect.objectContaining({ minX: 72, minY: 62, maxX: 419, maxY: 537 }),
    expect.objectContaining({ minX: 432, minY: 62, maxX: 727, maxY: 299 }),
    expect.objectContaining({ minX: 432, minY: 312, maxX: 727, maxY: 537 }),
  ]))
  expect(result.furniturePx.length).toBeGreaterThanOrEqual(1)
  expect(result.threshold).toBeGreaterThan(0)
  expect(result.threshold).toBeLessThan(255)
  expect(result.planBoundsPx).not.toBeNull()

  // Door gaps were sealed: no detected room is a sliver of a doorway.
  for (const room of result.roomsPx) {
    expect(room.maxX - room.minX).toBeGreaterThan(40)
    expect(room.maxY - room.minY).toBeGreaterThan(40)
  }

  // Metres conversion matches the calibrated scale and the plan bounds.
  const planBounds = result.converted.planBoundsM
  expect(planBounds.width).toBeCloseTo(
    (result.planBoundsPx.maxX - result.planBoundsPx.minX) / result.converted.pixelsPerMetre,
    1,
  )
  for (const room of result.converted.rooms) {
    expect(room.width).toBeGreaterThan(1)
    expect(room.depth).toBeGreaterThan(1)
    expect(room.x).toBeGreaterThanOrEqual(0)
    expect(room.z).toBeGreaterThanOrEqual(0)
  }

  // Rectangular free space still becomes a clean four-corner outline, not a
  // pixel staircase, and the metres outline matches the stored box.
  for (const [index, room] of result.converted.rooms.entries()) {
    expect(room.vertices).toHaveLength(4)
    const xs = room.vertices.map(([x]) => x)
    const zs = room.vertices.map(([, z]) => z)
    expect(Math.min(...xs)).toBeCloseTo(room.x, 2)
    expect(Math.max(...xs)).toBeCloseTo(room.x + room.width, 2)
    expect(Math.min(...zs)).toBeCloseTo(room.z, 2)
    expect(Math.max(...zs)).toBeCloseTo(room.z + room.depth, 2)
    expect(result.roomsPx[index].vertices).toHaveLength(4)
  }
})

test('traces a simplified outline around a concave pixel region', async ({ page }) => {
  await page.goto('/')
  const outline = await page.evaluate(async () => {
    const analyserPath = '/src/utils/floorPlanAnalyser.js'
    const analyser = await import(analyserPath)
    const width = 20
    const height = 20
    const labels = new Uint8Array(width * height)
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const inVertical = x < 6
        const inFoot = y >= 12
        if (inVertical || inFoot) labels[y * width + x] = 7
      }
    }
    return analyser.traceRegionOutline(labels, width, height, 7)
  })

  expect(outline).toHaveLength(6)
  for (const [x, z] of outline) {
    expect(Number.isInteger(x)).toBe(true)
    expect(Number.isInteger(z)).toBe(true)
  }

  const area = outline.reduce((sum, [x, z], index) => {
    const [nextX, nextZ] = outline[(index + 1) % outline.length]
    return sum + x * nextZ - nextX * z
  }, 0) / 2
  expect(Math.abs(area)).toBeCloseTo(232, 5)

  // The inner corner (6, 12) is a real reflex vertex, proving the trace follows
  // the notch instead of falling back to the 20 x 20 bounding box.
  expect(outline.some(([x, z]) => x === 6 && z === 12)).toBe(true)
})

test('converts polygon outlines to metres and keeps editing helpers in sync', async ({ page }) => {
  await page.goto('/')
  const helpers = await page.evaluate(async () => {
    const analyserPath = '/src/utils/floorPlanAnalyser.js'
    const analyser = await import(analyserPath)
    const analysis = {
      widthPx: 200,
      heightPx: 200,
      roomsPx: [{
        minX: 10,
        minY: 20,
        maxX: 110,
        maxY: 120,
        area: 8000,
        vertices: [[10, 20], [60, 20], [60, 70], [110, 70], [110, 120], [10, 120]],
      }],
      planBoundsPx: { minX: 0, minY: 0, maxX: 200, maxY: 200 },
      furniturePx: [],
    }
    const converted = analyser.roomsToMetres(analysis, 100)
    const room = converted.rooms[0]
    const bounds = { x: 0, z: 0, width: 4, depth: 4 }
    const moved = analyser.moveRoomRect(room, 0.3, 0.2, bounds)
    const resized = analyser.resizeRoomRect(room, room.width * 2, room.depth * 2, bounds)
    const merged = analyser.mergeRoomRects(room, { ...room, x: room.x + 2 })
    return { room, moved, resized, merged }
  })

  expect(helpers.room.vertices).toHaveLength(6)
  expect(helpers.room.x).toBeCloseTo(0.1, 3)
  expect(helpers.room.z).toBeCloseTo(0.2, 3)
  expect(helpers.room.width).toBeCloseTo(1, 3)
  expect(helpers.room.depth).toBeCloseTo(1, 3)
  expect(helpers.room.vertices[3]).toEqual([1.1, 0.7])

  expect(helpers.moved.x).toBeCloseTo(0.4, 3)
  expect(helpers.moved.vertices[0]).toEqual([0.4, 0.4])
  expect(helpers.resized.width).toBeCloseTo(2, 3)
  expect(helpers.resized.depth).toBeCloseTo(2, 3)
  expect(helpers.resized.vertices[3]).toEqual([2.1, 1.2])
  expect(helpers.merged.vertices).toBeUndefined()
})

test('correction helpers clamp, resize and merge rectangles', async ({ page }) => {
  await page.goto('/')
  const helpers = await page.evaluate(async () => {
    const analyserPath = '/src/utils/floorPlanAnalyser.js'
    const analyser = await import(analyserPath)
    const bounds = { x: 0, z: 0, width: 8, depth: 6 }
    const moved = analyser.moveRoomRect(
      { x: 1, z: 1, width: 2, depth: 2, name: 'A' },
      10,
      10,
      bounds,
    )
    const resized = analyser.resizeRoomRect(
      { x: 1, z: 1, width: 2, depth: 2 },
      100,
      0.1,
      bounds,
    )
    const merged = analyser.mergeRoomRects(
      { x: 1, z: 1, width: 2, depth: 2, name: 'A' },
      { x: 4, z: 3, width: 2, depth: 2, name: 'B' },
    )
    const histogram = new Uint32Array(256)
    histogram[20] = 1000
    histogram[240] = 1000
    const otsu = analyser.otsuThreshold(histogram)
    return { moved, resized, merged, otsu }
  })

  expect(helpers.moved.x).toBe(6)
  expect(helpers.moved.z).toBe(4)
  expect(helpers.moved.name).toBe('A')
  expect(helpers.resized.width).toBe(7)
  expect(helpers.resized.depth).toBe(0.5)
  expect(helpers.merged).toMatchObject({ x: 1, z: 1, width: 5, depth: 4, name: 'A' })
  expect(helpers.otsu).toBeGreaterThanOrEqual(20)
  expect(helpers.otsu).toBeLessThan(240)
})
