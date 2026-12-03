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
