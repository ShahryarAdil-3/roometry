import { expect, test, type Page } from '@playwright/test'

// Each test uses Playwright's isolated context; never use a real browser profile.
const openEditor = async (page: Page) => {
  await page.addInitScript(() => {
    localStorage.setItem('roometry_guest_mode', 'true')
    localStorage.setItem('roometry_guest_rooms', JSON.stringify([{
      id: 'editor-redesign',
      name: 'A considered space',
      floorPlan: {
        rooms: [{ id: 'design-room', name: 'A considered space', x: -4, z: -3, width: 8, depth: 6, height: 2.8 }],
        canvas: { width: 18, depth: 14 },
        selectedRoomId: 'design-room',
      },
    }]))
  })
  await page.goto('/app/editor-redesign')
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
}

test('descriptive view switching keeps canvas guidance and current view in sync', async ({ page }) => {
  await openEditor(page)
  const switchTo3D = page.getByRole('button', { name: 'Switch to 3D view', exact: true })
  await expect(switchTo3D).toHaveText('3D view')
  await expect(page.locator('.editor-header-mode')).toHaveText('2D plan')
  await expect(page.locator('.editor-canvas-guidance')).toContainText('Draw or select a room')
  await expect(page.getByRole('heading', { name: 'Design tools', exact: true })).toBeVisible()

  await switchTo3D.click()
  const switchTo2D = page.getByRole('button', { name: 'Switch to 2D planner', exact: true })
  await expect(switchTo2D).toHaveText('2D plan')
  await expect(page.locator('.editor-header-mode')).toHaveText('3D view')
  await expect(page.locator('.editor-canvas-guidance')).toContainText('Drag to orbit')
  await page.getByRole('button', { name: 'Visual Tools', exact: true }).click()
  await page.getByRole('combobox', { name: 'Camera', exact: true }).selectOption('firstPerson')
  await expect(page.locator('.editor-canvas-guidance')).toContainText('WASD')
  await expect(page.locator('.editor-canvas-guidance')).toContainText('Escape')
  await switchTo2D.click()
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
  await expect(page.locator('.editor-canvas-guidance')).toContainText('Draw or select a room')
})

test('initial 3D overview looks over the walls toward the room interior', async ({ page }) => {
  await openEditor(page)
  await page.getByRole('button', { name: 'Switch to 3D view', exact: true }).click()
  await expect(page.locator('.editor-canvas-stage')).toHaveAttribute('data-renderer-ready', 'true')
  const cameraHeight = await page.evaluate(async () => {
    const load = (path: string) => import(path)
    const fiber = await load('/node_modules/.vite/deps/@react-three_fiber.js')
    return [...fiber._roots.values()].at(-1)?.store.getState().camera.position.y
  })
  expect(cameraHeight).toBeGreaterThan(2.8 * 2)
})

test('overview reveals the interior while first-person keeps its ceiling', async ({ page }) => {
  await openEditor(page)
  await page.getByRole('button', { name: 'Switch to 3D view', exact: true }).click()
  await expect(page.locator('.editor-canvas-stage')).toHaveAttribute('data-renderer-ready', 'true')
  const surfaceHeight = () => page.evaluate(async () => {
    const load = (path: string) => import(path)
    const fiber = await load('/node_modules/.vite/deps/@react-three_fiber.js')
    const THREE = await load('/node_modules/.vite/deps/three.js')
    const state = [...fiber._roots.values()].at(-1)?.store.getState()
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 10, 0), new THREE.Vector3(0, -1, 0))
    return ray.intersectObjects(state.scene.children, true)[0]?.point.y
  })
  await expect.poll(surfaceHeight).toBeCloseTo(0)
  await page.getByRole('button', { name: 'Visual Tools', exact: true }).click()
  await page.getByRole('combobox', { name: 'Camera', exact: true }).selectOption('firstPerson')
  await expect.poll(surfaceHeight).toBeCloseTo(2.8)
})

for (const theme of ['light', 'dark']) {
  test(`compact desktop preserves guidance and 44px targets in ${theme} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript((theme) => localStorage.setItem('roometry-theme', theme), theme)
    await openEditor(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    for (const name of ['Back to dashboard', 'Scene controls menu', 'Undo', 'Redo', 'Save', 'Help', 'Switch to 3D view', 'Collapse scene controls']) {
      const button = page.getByRole('button', { name, exact: true })
      await expect(button).toBeVisible()
      const box = await button.boundingBox()
      expect(Math.round(box!.width), `${name} width`).toBeGreaterThanOrEqual(44)
      expect(Math.round(box!.height), `${name} height`).toBeGreaterThanOrEqual(44)
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(1024)
    }
    await expect(page.locator('.editor-onboarding')).toContainText('3D view')
    const guide = await page.locator('.editor-canvas-guidance').boundingBox()
    const canvas = await page.getByRole('application', { name: 'Floor map drawing canvas' }).boundingBox()
    expect(guide!.y + guide!.height).toBeLessThanOrEqual(canvas!.y)
    await page.getByRole('button', { name: 'Collapse scene controls', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Expand scene controls', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Scene controls menu', exact: true }).click()
    await expect(page.locator('.sidebar-mode-toggle button.active')).toHaveText('Simple')
  })
}
