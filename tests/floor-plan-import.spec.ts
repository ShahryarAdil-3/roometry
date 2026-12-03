import { expect, test } from '@playwright/test'
import { createThreeRoomPlan } from './helpers/threeRoomPlan'

test('imports a door-separated image as three editable rooms', async ({ page }) => {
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
  await expect(page.locator('.fimp-preview-canvas')).toBeVisible()
  await page.getByPlaceholder('e.g. My Apartment').fill('Imported Apartment')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.locator('.fimp-room-item')).toHaveCount(3)
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()

  await expect(page).toHaveURL(/\/app\//)
  await expect(page.locator('.editor-header-title h1')).toHaveText('Imported Apartment')
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
  await expect(page.locator('.room-rect')).toHaveCount(3)

  const importedProject = await page.evaluate(() => {
    const projects = JSON.parse(window.localStorage.getItem('roometry_guest_rooms') ?? '[]')
    return projects.find((project: { importedFromImage?: boolean }) => project.importedFromImage)
  })
  expect(importedProject.roomCount).toBe(3)
  expect(importedProject.floorPlan.rooms).toHaveLength(3)

  const { canvas, rooms } = importedProject.floorPlan
  for (const room of rooms) {
    expect(room.x).toBeGreaterThanOrEqual(-canvas.width / 2)
    expect(room.z).toBeGreaterThanOrEqual(-canvas.depth / 2)
    expect(room.x + room.width).toBeLessThanOrEqual(canvas.width / 2)
    expect(room.z + room.depth).toBeLessThanOrEqual(canvas.depth / 2)

    // Detection emits an outline, recentred with the room box.
    expect(Array.isArray(room.vertices)).toBe(true)
    expect(room.vertices.length).toBeGreaterThanOrEqual(4)
    const xs = room.vertices.map(([x]: [number, number]) => x)
    const zs = room.vertices.map(([, z]: [number, number]) => z)
    expect(Math.min(...xs)).toBeCloseTo(room.x, 1)
    expect(Math.min(...zs)).toBeCloseTo(room.z, 1)
    expect(Math.max(...xs)).toBeCloseTo(room.x + room.width, 1)
  }

  // The imported plan is centred on its own bounding box, not on the raw image
  // width (the old importer drifted by half the image margin).
  const minX = Math.min(...rooms.map((room) => room.x))
  const maxX = Math.max(...rooms.map((room) => room.x + room.width))
  const minZ = Math.min(...rooms.map((room) => room.z))
  const maxZ = Math.max(...rooms.map((room) => room.z + room.depth))
  expect(Math.abs((minX + maxX) / 2)).toBeLessThan(0.3)
  expect(Math.abs((minZ + maxZ) / 2)).toBeLessThan(0.3)
})

test('calibration and returning to detection preserve corrected rooms', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('roometry_guest_mode', 'true'))
  await page.goto('/dashboard')
  const image = await createThreeRoomPlan(page)
  await page.getByRole('button', { name: 'Import Floor Plan', exact: true }).click()
  await page.locator('.fimp-dropzone input[type="file"]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: image })
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByText('3 rooms detected', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('button', { name: 'Remove room 2', exact: true }).click()
  const firstName = page.locator('.fimp-room-item input[type="text"]').first()
  await firstName.fill('Corrected room')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  const width = page.getByLabel('Overall plan width (m)')
  await width.fill('24')
  await width.blur()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.locator('.fimp-room-item')).toHaveCount(2)
  await expect(firstName).toHaveValue('Corrected room')
})

test('failed import keeps the corrected plan and shows a recoverable error', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('roometry_guest_mode', 'true'))
  await page.goto('/dashboard')
  const image = await createThreeRoomPlan(page)
  await page.getByRole('button', { name: 'Import Floor Plan', exact: true }).click()
  await page.locator('.fimp-dropzone input[type="file"]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: image })
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByText('3 rooms detected', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'roometry_guest_rooms') throw new DOMException('Storage full', 'QuotaExceededError')
      original.call(this, key, value)
    }
  })
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()
  await expect(page.locator('.fimp-modal').getByRole('alert')).toContainText(/storage|space|save/i)
  await expect(page.locator('.fimp-room-item')).toHaveCount(3)
  await expect(page.getByRole('button', { name: 'Create Project', exact: true })).toBeEnabled()
})
