import { expect, test, type Download } from '@playwright/test'

async function readDownloadBytes(download: Download) {
  const stream = await download.createReadStream()
  const chunks: Uint8Array[] = []
  for await (const chunk of stream) {
    chunks.push(chunk as Uint8Array)
  }
  const bytes = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0))
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

test('redirects unauthenticated editor visits to login', async ({ page }) => {
  await page.goto('/app/protected-project')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'Sign in to Roometry.' })).toBeVisible()
})

test('shows the desktop-width notice instead of a crushed editor', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 })
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/app')

  await expect(page.getByRole('alert')).toContainText('Roometry needs a wider window.')
  await expect(page.getByRole('button', { name: 'Save', exact: true })).not.toBeVisible()

  await page.getByRole('button', { name: 'Back to dashboard', exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
})

test('creates, saves, reloads, and visualizes a guest project', async ({ page }) => {
  test.setTimeout(90_000)
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')

  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  await page.getByPlaceholder('My Living Room').fill('Phase 3 Regression')
  const numericFields = page.locator('.modal-form input[type="number"]')
  await numericFields.nth(0).fill('12')
  await numericFields.nth(1).fill('10')
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()

  await expect(page).toHaveURL(/\/app\/room_/)
  const floorMap = page.getByRole('application', { name: 'Floor map drawing canvas' })
  await expect(floorMap).toBeVisible()
  await expect(page.locator('.controls-tabs button.active')).toHaveText('Planner Tools')

  const widthInput = page.locator('label').filter({ hasText: /^Width \(m\)/ }).locator('input')
  await expect(widthInput).toHaveValue('12')
  await widthInput.fill('11')
  await widthInput.blur()

  const saveStatus = page.locator('.editor-save-status')
  await expect(saveStatus).toHaveText('Unsaved changes')

  await page.keyboard.press('?')
  const helpDialog = page.getByRole('dialog', { name: 'Help' })
  await expect(helpDialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(helpDialog).toBeHidden()

  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(widthInput).toHaveValue('12')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(widthInput).toHaveValue('11')

  await page.getByLabel('Room Type').selectOption('bedroom')
  await page.getByLabel('Room Notes').fill('Window seat idea')

  await page.getByRole('button', { name: 'More tools: doors, windows, room shape' }).click()
  await page.locator('summary', { hasText: 'Doors' }).click()
  await page.getByRole('button', { name: 'Add Door (north)' }).click()
  await page.locator('summary', { hasText: 'Windows' }).click()
  await page.getByLabel('Offset').nth(1).fill('2.5')
  await page.getByLabel('Sill (m)').fill('0.9')
  await page.getByRole('button', { name: 'Add Window (north)' }).click()

  await expect(page.locator('.plan-door')).toHaveCount(1)
  await expect(page.locator('.plan-window')).toHaveCount(1)
  await expect(page.locator('.room-rect small')).toContainText('110.0 m²')
  await expect(page.locator('.floor-map-footnote')).toContainText('110.0 m²')

  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const exportDialog = page.getByRole('dialog', { name: 'Export 2D plan' })
  await expect(exportDialog).toBeVisible()
  const exportPreview = exportDialog.locator('.plan-export-preview')
  await expect(exportPreview.locator('svg')).toHaveCount(1)
  await expect(exportPreview).toContainText('Phase 3 Regression')
  await expect(exportPreview).toContainText('110.0 m²')
  await expect(exportPreview.locator('.plan-export-north')).toContainText('N')
  await expect(exportPreview.locator('.plan-export-scale')).toContainText(/\d+ m/)
  await expect(exportPreview.locator('.plan-export-door')).toHaveCount(1)
  await expect(exportPreview.locator('.plan-export-window')).toHaveCount(1)

  const svgDownloadPromise = page.waitForEvent('download')
  await exportDialog.getByRole('button', { name: 'Download SVG' }).click()
  const svgDownload = await svgDownloadPromise
  expect(svgDownload.suggestedFilename()).toBe('phase-3-regression.svg')
  const svgText = new TextDecoder().decode(await readDownloadBytes(svgDownload))
  expect(svgText).toContain('<svg xmlns="http://www.w3.org/2000/svg"')
  expect(svgText).toContain('Phase 3 Regression')
  expect(svgText).toContain('class="plan-export-scale"')
  expect(svgText).toContain('class="plan-export-north"')

  const pngDownloadPromise = page.waitForEvent('download')
  await exportDialog.getByRole('button', { name: 'Download PNG' }).click()
  const pngDownload = await pngDownloadPromise
  expect(pngDownload.suggestedFilename()).toBe('phase-3-regression.png')
  const png = await readDownloadBytes(pngDownload)
  expect(png.length).toBeGreaterThan(1000)
  expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

  await exportDialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(exportDialog).toBeHidden()

  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Project saved!', { exact: true })).toBeVisible()
  await expect(saveStatus).toHaveText(/^Saved/)

  const savedProject = await page.evaluate(() => {
    const projects = JSON.parse(window.localStorage.getItem('roometry_guest_rooms') ?? '[]')
    const project = projects.find((entry: { name?: string }) => entry.name === 'Phase 3 Regression')
    const room = project?.floorPlan?.rooms?.[0]
    return {
      width: room?.width,
      type: room?.type,
      notes: room?.notes,
      doors: room?.doors?.length,
      windows: room?.windows?.length,
      hasRoom: 'room' in (project?.snapshot ?? {}),
      hasLivePreview: 'livePreview' in (project?.floorPlan ?? {}),
    }
  })
  expect(savedProject).toEqual({
    width: 11,
    type: 'bedroom',
    notes: 'Window seat idea',
    doors: 1,
    windows: 1,
    hasRoom: false,
    hasLivePreview: false,
  })

  await page.reload()
  await expect(floorMap).toBeVisible()
  await expect(widthInput).toHaveValue('11')
  await expect(page.getByLabel('Room Type')).toHaveValue('bedroom')
  await expect(page.getByLabel('Room Notes')).toHaveValue('Window seat idea')
  await expect(page.locator('.plan-door')).toHaveCount(1)
  await expect(page.locator('.plan-window')).toHaveCount(1)
  await expect(page.locator('.controls-tabs button.active')).toHaveText('Planner Tools')

  await page.getByRole('button', { name: '3D Visualize', exact: true }).click()
  const stage3D = page.locator('.editor-canvas-stage')
  await expect(stage3D).toHaveAttribute('data-renderer-ready', 'true', { timeout: 30_000 })
  await expect(stage3D).toHaveAttribute('data-scene-rooms', '1')
  const canvas3D = stage3D.locator('canvas')
  await expect(canvas3D).toBeVisible()
  expect(await canvas3D.evaluate((canvas: HTMLCanvasElement) => canvas.width)).toBeGreaterThan(0)
  expect(await canvas3D.evaluate((canvas: HTMLCanvasElement) => canvas.height)).toBeGreaterThan(0)
  await expect(page.locator('.editor-canvas-fallback')).toHaveCount(0)

  await page.getByRole('button', { name: '2D Planner', exact: true }).click()
  await expect(floorMap).toBeVisible()

  await widthInput.fill('10')
  await widthInput.blur()
  await expect(saveStatus).toHaveText('Unsaved changes')
  await expect.poll(async () => page.evaluate(() => {
    const projects = JSON.parse(window.localStorage.getItem('roometry_guest_rooms') ?? '[]')
    const project = projects.find((entry: { name?: string }) => entry.name === 'Phase 3 Regression')
    return project?.floorPlan?.rooms?.[0]?.width
  }), { timeout: 10_000 }).toBe(10)
  await expect(saveStatus).toHaveText(/^Saved/)

  await widthInput.fill('9')
  await widthInput.blur()
  await expect(saveStatus).toHaveText('Unsaved changes')

  await page.getByRole('button', { name: 'Back to dashboard' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.locator('.project-card-title', { hasText: 'Phase 3 Regression' })).toBeVisible()
  expect(await page.evaluate(() => {
    const projects = JSON.parse(window.localStorage.getItem('roometry_guest_rooms') ?? '[]')
    const project = projects.find((entry: { name?: string }) => entry.name === 'Phase 3 Regression')
    return project?.floorPlan?.rooms?.[0]?.width
  })).toBe(9)

  expect(pageErrors).toEqual([])
})
