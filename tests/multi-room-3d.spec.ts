import { expect, test } from '@playwright/test'
import { createThreeRoomPlan } from './helpers/threeRoomPlan'

test('renders every imported room in the 3D scene', async ({ page }) => {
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
  await page.getByPlaceholder('e.g. My Apartment').fill('Imported Apartment')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.locator('.fimp-room-item')).toHaveCount(3)
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()

  await expect(page).toHaveURL(/\/app\//)
  await page.getByRole('button', { name: '3D Visualize', exact: true }).click()

  const stage3D = page.locator('.editor-canvas-stage')
  await expect(stage3D).toHaveAttribute('data-renderer-ready', 'true', { timeout: 30_000 })
  await expect(stage3D).toHaveAttribute('data-scene-rooms', '3')

  const firstFocus = await stage3D.getAttribute('data-scene-focus')
  expect(firstFocus).toBeTruthy()

  await page.getByRole('button', { name: '2D Planner', exact: true }).click()
  await page.locator('.room-chip').nth(1).click()
  await page.getByRole('button', { name: '3D Visualize', exact: true }).click()

  await expect(stage3D).toHaveAttribute('data-renderer-ready', 'true', { timeout: 30_000 })
  await expect(stage3D).toHaveAttribute('data-scene-rooms', '3')
  await expect(stage3D).not.toHaveAttribute('data-scene-focus', firstFocus as string)

  await page.getByRole('button', { name: 'Back to dashboard' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  expect(pageErrors).toEqual([])
})