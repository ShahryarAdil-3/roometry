import { expect, test, type Page } from '@playwright/test'

const seed = async (page: Page) => {
  await page.addInitScript(() => {
    localStorage.setItem('roometry_guest_mode', 'true')
    if (sessionStorage.getItem('workflow-seeded')) return
    sessionStorage.setItem('workflow-seeded', 'true')
    const floorPlan = {
      rooms: [{ id: 'room-a', name: 'Studio', x: -4, z: -3, width: 8, depth: 6, height: 2.8 }],
      canvas: { width: 18, depth: 14, pixelsPerMeter: 36 },
      selectedRoomId: 'room-a',
    }
    localStorage.setItem('roometry_guest_rooms', JSON.stringify([
      { id: 'project-a', name: 'Studio', floorPlan, snapshot: { floorPlan, furniture: [], floor: { color: '#ffffff', textureUrl: '/textures/wood.jpg' } } },
      { id: 'project-b', name: 'Blank Studio', floorPlan, snapshot: { floorPlan, furniture: [] } },
    ]))
  })
}

const openStudio = async (page: Page) => {
  await seed(page)
  await page.goto('/dashboard')
  await page.locator('.project-card').filter({ hasText: 'Studio' }).filter({ hasNotText: 'Blank Studio' }).click()
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
}

test('opening another project replaces materials instead of inheriting the previous project', async ({ page }) => {
  await openStudio(page)
  await page.getByRole('button', { name: 'Back to dashboard', exact: true }).click()
  await page.locator('.project-card').filter({ hasText: 'Blank Studio' }).click()
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
  const texture = await page.evaluate(async () => {
    const storeUrl = performance.getEntriesByType('resource').map((entry) => entry.name).find((url) => new URL(url).pathname === '/src/store/useSceneStore.ts')!
    const { useSceneStore } = await import(storeUrl) as typeof import('../src/store/useSceneStore')
    return useSceneStore.getState().floor.textureUrl ?? null
  })
  expect(texture).toBeNull()
})

test('browser Back preserves pending edits before leaving the editor', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(async () => {
    const storeUrl = performance.getEntriesByType('resource').map((entry) => entry.name).find((url) => new URL(url).pathname === '/src/store/useSceneStore.ts')!
    const { useSceneStore } = await import(storeUrl) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().updateRoom('room-a', { notes: 'Keep this before autosave runs' })
  })
  await page.goBack()
  await expect(page).toHaveURL(/\/dashboard$/)
  const notes = await page.evaluate(() => JSON.parse(localStorage.getItem('roometry_guest_rooms')!)[0].snapshot.floorPlan.rooms[0].notes)
  expect(notes).toBe('Keep this before autosave runs')
})

test('saving a project keeps its model library and study settings after opening another project', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(async () => {
    const storeUrl = performance.getEntriesByType('resource').map((entry) => entry.name).find((url) => new URL(url).pathname === '/src/store/useSceneStore.ts')!
    const { useSceneStore } = await import(storeUrl) as typeof import('../src/store/useSceneStore')
    const state = useSceneStore.getState()
    state.addImportedModel({ id: 'sample', name: 'Sample chair', url: '/models/sample-chair.glb' })
    state.setSunlight({ latitude: 15, timeMinutes: 660 })
    state.setDesignMetrics({ currency: 'EUR', floorRate: 23, wallRate: 11 })
  })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.editor-save-status')).toHaveText(/^Saved/)
  expect(await page.evaluate(() => {
    const project = JSON.parse(localStorage.getItem('roometry_guest_rooms')!).find((entry: { id: string }) => entry.id === 'project-a')
    return project.snapshot.importedModels?.map((model: { id: string }) => model.id)
  })).toEqual(['sample'])
  await page.getByRole('button', { name: 'Back to dashboard', exact: true }).click()
  await page.locator('.project-card').filter({ hasText: 'Blank Studio' }).click()
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
  await page.getByRole('button', { name: 'Back to dashboard', exact: true }).click()
  await page.locator('.project-card').filter({ hasText: 'Studio' }).filter({ hasNotText: 'Blank Studio' }).click()
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
  expect(await page.evaluate(async () => {
    const storeUrl = performance.getEntriesByType('resource').map((entry) => entry.name).find((url) => new URL(url).pathname === '/src/store/useSceneStore.ts')!
    const { useSceneStore } = await import(storeUrl) as typeof import('../src/store/useSceneStore')
    const { importedModels, sunlight, designMetrics } = useSceneStore.getState()
    return { models: importedModels.map((model) => model.id), latitude: sunlight.latitude, rate: designMetrics.floorRate }
  })).toEqual({ models: ['sample'], latitude: 15, rate: 23 })
})

test('cache quota errors are visible while keeping edits available', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(async () => {
    const storeUrl = performance.getEntriesByType('resource').map((entry) => entry.name).find((url) => new URL(url).pathname === '/src/store/useSceneStore.ts')!
    const { useSceneStore } = await import(storeUrl) as typeof import('../src/store/useSceneStore')
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'roometry-scene') throw new DOMException('Storage full', 'QuotaExceededError')
      original.call(this, key, value)
    }
    useSceneStore.getState().updateRoom('room-a', { notes: 'Still editable' })
  })
  await expect(page.getByRole('alert').filter({ hasText: 'scene cache' })).toBeVisible()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.editor-save-status')).toHaveText(/^Saved/)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('roometry_guest_rooms')!)[0].snapshot.floorPlan.rooms[0].notes)).toBe('Still editable')
})

test('renaming updates metadata without overwriting a newer saved scene', async ({ page }) => {
  await seed(page)
  await page.goto('/dashboard')
  const card = page.locator('.project-card').filter({ hasText: 'Studio' }).filter({ hasNotText: 'Blank Studio' })
  await card.locator('.project-card-more-btn').click()
  await card.locator('.project-card-action-btn').first().click()
  await page.evaluate(() => {
    const projects = JSON.parse(localStorage.getItem('roometry_guest_rooms')!)
    projects[0].snapshot.floorPlan.rooms[0].notes = 'Saved by another tab'
    localStorage.setItem('roometry_guest_rooms', JSON.stringify(projects))
  })
  await page.locator('.modal-content input[type="text"]').fill('Renamed')
  await page.getByRole('button', { name: 'Save Changes' }).click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('roometry_guest_rooms')!)[0].snapshot.floorPlan.rooms[0].notes)).toBe('Saved by another tab')
})

test('project cards expose separate named keyboard actions without nested buttons', async ({ page }) => {
  await seed(page)
  await page.goto('/dashboard')
  const card = page.locator('.project-card').filter({ hasText: 'Studio' }).filter({ hasNotText: 'Blank Studio' })
  const open = card.getByRole('button', { name: 'Open Studio', exact: true })
  await expect(open).toHaveJSProperty('tagName', 'BUTTON')
  await expect(card.locator('button button, [role="button"] button')).toHaveCount(0)
  await expect(card.getByRole('button', { name: 'Rename Studio' })).toHaveCount(0)
  const actions = card.getByRole('button', { name: 'Actions for Studio' })
  await actions.focus()
  await page.keyboard.press('Enter')
  await expect(actions).toHaveAttribute('aria-expanded', 'true')
  await card.getByRole('button', { name: 'Rename Studio' }).click()
  await expect(page.getByRole('dialog', { name: 'Edit Project' })).toBeVisible()
  await page.keyboard.press('Escape')
  await open.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/app\/project-a$/)
})

test('dashboard previews preserve concave outlines instead of drawing bounding rectangles', async ({ page }) => {
  await seed(page)
  await page.goto('/dashboard')
  const vertices = [[-4, -3], [4, -3], [4, -1], [0, -1], [0, 3], [-4, 3]]
  await page.evaluate((points) => {
    const projects = JSON.parse(localStorage.getItem('roometry_guest_rooms')!)
    projects[0].floorPlan.rooms[0].vertices = points
    projects[0].snapshot.floorPlan.rooms[0].vertices = points
    localStorage.setItem('roometry_guest_rooms', JSON.stringify(projects))
  }, vertices)
  await page.reload()
  const outline = page.locator('.project-card').filter({ hasNotText: 'Blank Studio' }).locator('.project-plan-thumbnail-room')
  await expect(outline).toHaveJSProperty('tagName', 'polygon')
  await expect(outline).toHaveAttribute('points', vertices.map(point => point.join(',')).join(' '))
})

test('unreadable guest storage reports recovery instead of claiming there are no projects', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('roometry_guest_mode', 'true')
    localStorage.setItem('roometry_guest_rooms', '{broken')
  })
  await page.goto('/dashboard')
  await expect(page.locator('.dashboard-error')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('roometry_guest_rooms'))).toBe('{broken')
})
