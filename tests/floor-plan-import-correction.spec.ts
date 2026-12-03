import { expect, test } from '@playwright/test'
import { createThreeRoomPlan } from './helpers/threeRoomPlan'

test('correction screen can remove and merge detected rooms before import', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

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
  await expect(page.getByLabel(/Overall plan width/)).toHaveValue('12')

  // The correction canvas is interactive: drag the first room a little.
  const canvas = page.locator('.fimp-preview-canvas')
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  if (box) {
    const startX = box.x + box.width * 0.3
    const startY = box.y + box.height * 0.45
    await page.mouse.move(startX, startY)
    await page.mouse.down()
    await page.mouse.move(startX + 12, startY + 6, { steps: 4 })
    await page.mouse.up()
  }
  await expect(page.getByText(/Room \d ·/)).toBeVisible()

  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.locator('.fimp-room-item')).toHaveCount(3)

  await page.getByRole('button', { name: 'Remove room 1', exact: true }).click()
  await expect(page.locator('.fimp-room-item')).toHaveCount(2)

  await page.getByRole('button', { name: /Merge room 2 with previous/ }).click()
  await expect(page.locator('.fimp-room-item')).toHaveCount(1)

  await page.getByRole('button', { name: 'Create Project', exact: true }).click()
  await expect(page).toHaveURL(/\/app\//)

  const importedProject = await page.evaluate(() => {
    const projects = JSON.parse(window.localStorage.getItem('roometry_guest_rooms') ?? '[]')
    return projects.find((project: { importedFromImage?: boolean }) => project.importedFromImage)
  })
  expect(importedProject.floorPlan.rooms).toHaveLength(1)
  expect(pageErrors).toEqual([])
})
