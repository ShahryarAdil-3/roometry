import { expect, test } from '@playwright/test'
import { createTemplatePlanBase64 } from './helpers/templatePlan'

test('keeps compact rooms whose hollow wall ring resembles a furniture block', async ({ page }) => {
  await page.goto('/')
  const base64 = await createTemplatePlanBase64(page)

  const result = await page.evaluate(async (encoded) => {
    const analyserPath = '/src/utils/floorPlanAnalyser.js'
    const analyser = await import(analyserPath)
    const image = new Image()
    image.src = `data:image/png;base64,${encoded}`
    await image.decode()

    const analysis = analyser.analyseFloorPlan(image, { assumedPlanWidthM: 12 })
    return {
      rooms: analysis.roomsPx.map((room) => ({
        minX: Math.round(room.minX),
        minY: Math.round(room.minY),
        maxX: Math.round(room.maxX),
        maxY: Math.round(room.maxY),
      })),
      furniture: analysis.furniturePx.map((item) => ({
        minX: Math.round(item.minX),
        minY: Math.round(item.minY),
        maxX: Math.round(item.maxX),
        maxY: Math.round(item.maxY),
      })),
      planBounds: analysis.planBoundsPx,
      warnings: analysis.warnings,
    }
  }, base64)

  // The inner room must survive. Its door gap is sealed, so it stays a room
  // instead of being merged into the main space.
  expect(result.rooms).toHaveLength(2)
  const inner = result.rooms.find((room) => room.minX > 290 && room.minX < 330)
  expect(inner).toBeTruthy()
  expect(Math.abs(inner!.minY - 212)).toBeLessThanOrEqual(2)
  expect(Math.abs(inner!.maxX - 527)).toBeLessThanOrEqual(2)
  expect(Math.abs(inner!.maxY - 367)).toBeLessThanOrEqual(2)

  // The hollow wall ring is a wall, not a solid furniture block.
  expect(result.furniture).toHaveLength(0)

  // The solid title banner is not part of the plan outline.
  expect(result.planBounds).not.toBeNull()
  expect(Math.abs(result.planBounds!.minY - 90)).toBeLessThanOrEqual(2)
  expect(result.warnings).toEqual([])
})
