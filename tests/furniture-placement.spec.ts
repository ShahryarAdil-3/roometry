import { expect, test } from '@playwright/test'
import { createThreeRoomPlan } from './helpers/threeRoomPlan'

// The active room is translated to the scene origin, so a click on the middle
// of the 3D stage must land at that room's local (0, z) point. The imported
// plan's first room is deliberately off-centre on the canvas, which is exactly
// the case that used to shift every drop by the room's canvas centre.
test('furniture lands where the floor was clicked', async ({ page }) => {
  test.setTimeout(90_000)
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')
  const image = await createThreeRoomPlan(page)

  await page.getByRole('button', { name: 'Import Floor Plan', exact: true }).click()
  await page.locator('.fimp-dropzone input[type="file"]').setInputFiles({
    name: 'three-room-plan.png',
    mimeType: 'image/png',
    buffer: image,
  })
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByText('3 rooms detected', { exact: false })).toBeVisible()
  await page.getByPlaceholder('e.g. My Apartment').fill('Placement Apartment')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()

  await expect(page).toHaveURL(/\/app\//)
  await page.getByRole('button', { name: '3D Visualize', exact: true }).click()

  const stage3D = page.locator('.editor-canvas-stage')
  await expect(stage3D).toHaveAttribute('data-renderer-ready', 'true', { timeout: 30_000 })

  // Confirm the selected room really is off-centre on the plan canvas.
  const roomCentreX = await page.evaluate(() => {
    const raw = JSON.parse(window.localStorage.getItem('roometry-scene') ?? '{}')
    const plan = raw.state?.floorPlan
    const room = plan?.rooms?.find((entry: { id: string }) => entry.id === plan.selectedRoomId)
    return room ? room.x + room.width / 2 : null
  })
  expect(roomCentreX).not.toBeNull()
  expect(Math.abs(roomCentreX as number)).toBeGreaterThan(0.5)

  // Top view looks straight down at the active room's centre, so the middle of
  // the canvas maps to room-local (0, 0) instead of an off-screen floor point.
  await page.getByRole('combobox', { name: 'Camera' }).selectOption('top')
  await page.locator('summary').filter({ hasText: 'Furniture' }).click()
  await page.getByRole('button', { name: 'Place sofa', exact: true }).click()

  const canvas = page.locator('.editor-canvas-stage canvas')
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(150)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)

  const position = await page.evaluate(() => {
    const raw = JSON.parse(window.localStorage.getItem('roometry-scene') ?? '{}')
    return raw.state?.furniture?.at(-1)?.position ?? null
  })

  expect(position).not.toBeNull()
  expect(Math.abs(position[0])).toBeLessThan(0.3)
  expect(Math.abs(position[2])).toBeLessThan(0.3)
  expect(pageErrors).toEqual([])
})
