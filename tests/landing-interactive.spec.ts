import { expect, test } from '@playwright/test'

test('room demo changes finishes and lighting without changing saved projects', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('roometry_guest_rooms', '[{"id":"keep-my-project"}]')
    localStorage.setItem('roometry-scene', '{"keep":"my scene"}')
  })
  await page.goto('/')
  const demo = page.getByRole('region', { name: 'Interactive room preview' })
  await expect(demo).toBeVisible()
  await expect(demo.locator('canvas')).toBeVisible()
  await demo.getByRole('button', { name: 'Clay walls', exact: true }).click()
  await expect(demo.getByRole('button', { name: 'Clay walls', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(demo.getByRole('status')).toContainText('Clay')
  await demo.getByRole('button', { name: 'Evening', exact: true }).click()
  await expect(demo.getByRole('status')).toContainText('Evening')
  await demo.getByRole('button', { name: 'Reset room preview' }).click()
  await expect(demo.getByRole('button', { name: 'Sage walls', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(demo.getByRole('button', { name: 'Daylight', exact: true })).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(() => localStorage.getItem('roometry_guest_rooms'))).toBe('[{"id":"keep-my-project"}]')
  expect(await page.evaluate(() => localStorage.getItem('roometry-scene'))).toBe('{"keep":"my scene"}')
})

test('hero offers direct guest access without registration', async ({ page }) => {
  await page.goto('/')
  await page.locator('.hero-section').getByRole('button', { name: 'Try without an account' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.locator('.dashboard-shell')).toBeVisible()
})

test('preview controls work from the keyboard', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.room-preview canvas')).toBeVisible()
  const clay = page.getByRole('button', { name: 'Clay walls', exact: true })
  await expect(clay).toBeEnabled()
  await clay.focus()
  await page.keyboard.press('Enter')
  await expect(clay).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Rotate room right' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: 'Interactive room preview' }).getByRole('status')).toContainText('View rotated')
})

test('camera buttons offer elevation and reset without recreating the canvas', async ({ page }) => {
  await page.goto('/')
  const canvas = page.locator('.room-preview canvas')
  await expect(canvas).toBeVisible()
  await canvas.evaluate((element) => element.setAttribute('data-reset-check', 'original'))
  await page.getByRole('button', { name: 'Tilt room view up', exact: true }).click()
  await expect(page.locator('.preview-caption')).toContainText('View rotated')
  await page.getByRole('button', { name: 'Tilt room view down', exact: true }).click()
  await page.getByRole('button', { name: 'Reset room preview' }).click()
  await expect(canvas).toHaveAttribute('data-reset-check', 'original')
  await expect(page.locator('.preview-caption')).not.toContainText('View rotated')
})

test('a browser without WebGL still has a room illustration and working navigation', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (contextId, ...args) {
      if (String(contextId).includes('webgl')) return null
      return getContext.call(this, contextId, ...args)
    } as typeof getContext
  })
  await page.goto('/')
  await expect(page.getByText('3D preview is unavailable on this browser.')).toBeVisible()
  await expect(page.getByRole('img', { name: 'Illustrated living room' })).toBeVisible()
  await page.getByRole('link', { name: 'Start Designing', exact: true }).click()
  await expect(page).toHaveURL(/\/register$/)
})

test('a failed room download shows an illustration and disables preview controls', async ({ page }) => {
  await page.route('**/src/pages/Landing/RoomScene.jsx*', (route) => route.abort())
  await page.goto('/')
  await expect(page.getByText('3D preview is unavailable on this browser.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Clay walls', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Rotate room right' })).toBeDisabled()
  await expect(page.getByRole('region', { name: 'Interactive room preview' }).getByRole('status')).toContainText('Static room illustration')
})

test('the public landing does not initialize account services or load account routes', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.goto('/')
  await expect(page.locator('.room-preview canvas')).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(requests.filter((url) => /\/src\/pages\/(Auth|Dashboard|Editor)\/|firebase_(auth|firestore)|firebaseapp\.com|apis\.google\.com/.test(url))).toEqual([])
  await page.getByRole('link', { name: 'Start Designing', exact: true }).click()
  await expect(page).toHaveURL(/\/register$/)
  await expect(page.getByRole('heading', { name: 'Create your account.' })).toBeVisible()
})

test('an offscreen mobile preview waits for visibility before downloading 3D', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 })
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  await expect(page.locator('.hero-title')).toBeVisible()
  expect(requests.filter((url) => /\/src\/pages\/Landing\/RoomScene|three|react-three/.test(url))).toEqual([])
  const stage = page.locator('.room-preview-stage')
  await stage.scrollIntoViewIfNeeded()
  await expect(stage.locator('canvas')).toBeVisible()
  await page.getByRole('button', { name: 'Clay walls', exact: true }).click()
  await expect(page.locator('.preview-caption')).toContainText('Clay')
})

test('a partially visible mobile preview waits until the room is fully in view', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 823 })
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  expect(requests.filter((url) => /\/src\/pages\/Landing\/RoomScene|three|react-three/.test(url))).toEqual([])
  await page.locator('.room-preview-stage').scrollIntoViewIfNeeded()
  await expect(page.locator('.room-preview canvas')).toBeVisible()
})

test('an offscreen preview can initialize after rotating to a short landscape viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  await page.setViewportSize({ width: 844, height: 320 })
  await page.locator('.room-preview-stage').scrollIntoViewIfNeeded()
  await expect(page.locator('.room-preview canvas')).toBeVisible()
})

test('camera controls stay disabled until the scene has loaded', async ({ page }) => {
  let release: () => void = () => {}
  const download = new Promise<void>((done) => { release = done })
  await page.route('**/src/pages/Landing/RoomScene.jsx*', async (route) => {
    await download
    await route.continue()
  })
  await page.goto('/')
  await expect(page.getByText('Preparing your room preview…')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rotate room right' })).toBeDisabled()
  release()
  await expect(page.getByRole('button', { name: 'Rotate room right' })).toBeEnabled()
  await page.getByRole('button', { name: 'Rotate room right' }).click()
  await expect(page.locator('.preview-caption')).toContainText('View rotated')
})

test('landing fonts load without a cross-origin stylesheet dependency', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  expect(requests.filter((url) => /fonts\.googleapis\.com|fonts\.gstatic\.com/.test(url))).toEqual([])
  expect(await page.evaluate(() => document.fonts.check('700 24px Bitter') && document.fonts.check('400 16px Archivo'))).toBe(true)
})

test('brand asset is available and navigation does not load the editor scene', async ({ page, request }) => {
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.goto('/')
  await expect(page.locator('.landing-logo .roometry-brand')).toBeVisible()
  const icon = await request.get('/favicon.svg')
  expect(icon.ok()).toBe(true)
  expect(await icon.text()).toContain('<svg')
  await expect(page.locator('.room-preview canvas')).toBeVisible()
  expect(requests.some((url) => /\/src\/components\/canvas\/Canvas3D|\/src\/pages\/Editor\//.test(url))).toBe(false)
})
