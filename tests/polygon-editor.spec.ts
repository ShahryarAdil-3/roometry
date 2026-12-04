import { expect, test, type Page } from '@playwright/test'

const readRoom = async (page: Page) =>
  page.evaluate(async () => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    const room = useSceneStore.getState().floorPlan.rooms[0]
    return {
      id: room?.id ?? null,
      vertices: room?.vertices ?? [],
      bounds: room ? { x: room.x, z: room.z, width: room.width, depth: room.depth } : null,
      selectedRoomId: useSceneStore.getState().floorPlan.selectedRoomId,
      message: useSceneStore.getState().floorPlan.constraintMessage,
      rooms: useSceneStore.getState().floorPlan.rooms.length,
    }
  })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')
})

async function createRoomProject(page: Page, name: string) {
  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  await page.getByPlaceholder('My Living Room').fill(name)
  const numericFields = page.locator('.modal-form input[type="number"]')
  await numericFields.nth(0).fill('8')
  await numericFields.nth(1).fill('7')
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()
  await expect(page).toHaveURL(/\/app\/room_/)
  await expect(
    page.getByRole('application', { name: 'Floor map drawing canvas' }),
  ).toBeVisible()
  await page.locator('.plan-room-fill').first().click()
}

test('adds, drags, deletes and resets polygon corners from the plan', async ({ page }) => {
  test.setTimeout(90_000)
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await createRoomProject(page, 'Corner Editing')

  const start = await readRoom(page)
  expect(start.vertices).toHaveLength(4)
  expect(start.selectedRoomId).toBe(start.id)

  await page.getByRole('button', { name: 'Edit room corners', exact: true }).click()
  await expect(page.locator('.plan-vertex')).toHaveCount(4)
  await expect(page.locator('.plan-vertex-add')).toHaveCount(4)

  await page.locator('.plan-vertex-add').first().click()
  await expect(page.locator('.plan-vertex')).toHaveCount(5)

  const afterInsert = await readRoom(page)
  expect(afterInsert.vertices).toHaveLength(5)
  expect(
    await page.evaluate(async (points) => {
      const geometryPath = '/src/utils/roomGeometry.ts'
      const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
      const simplified = geometry.simplifyPolygon(points as [number, number][])
      return {
        corners: simplified.length,
        rectangle: geometry.isAxisAlignedRectangle(simplified),
      }
    }, afterInsert.vertices),
  ).toEqual({ corners: 4, rectangle: true })

  const midpoint = afterInsert.vertices[1]
  const handle = page.locator('.plan-vertex').nth(1)
  const box = await handle.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 - 34, box.y + box.height / 2 - 52, { steps: 10 })
  await page.mouse.up()

  const afterDrag = await readRoom(page)
  expect(afterDrag.vertices).toHaveLength(5)
  expect(afterDrag.vertices[1]).not.toEqual(midpoint)
  await expect(page.locator('.plan-vertex.selected')).toHaveCount(1)

  const simpleAfterDrag = await page.evaluate(async (points) => {
    const geometryPath = '/src/utils/roomGeometry.ts'
    const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
    return geometry.isSimplePolygon(points as [number, number][])
  }, afterDrag.vertices)
  expect(simpleAfterDrag).toBe(true)

  await page
    .getByRole('button', { name: 'More tools: doors, windows, room shape', exact: true })
    .click()
  await page.getByRole('button', { name: 'Reset to rectangle', exact: true }).click()
  const afterReset = await readRoom(page)
  expect(afterReset.vertices).toHaveLength(4)
  expect(afterReset.message).toBeNull()
  await expect(page.locator('.plan-vertex')).toHaveCount(4)

  await page.locator('.plan-vertex-add').first().click()
  await expect(page.locator('.plan-vertex')).toHaveCount(5)

  await page.locator('.plan-vertex').nth(2).click()
  await expect(page.locator('.plan-vertex.selected')).toHaveCount(1)
  await page.keyboard.press('Delete')
  await expect(page.locator('.plan-vertex')).toHaveCount(4)

  const afterDelete = await readRoom(page)
  expect(afterDelete.vertices).toHaveLength(4)
  expect(afterDelete.rooms).toBe(1)

  await page.getByRole('button', { name: 'Finish editing corners', exact: true }).click()
  await expect(page.locator('.plan-vertex')).toHaveCount(0)
  await expect(page.locator('.resize-handle')).not.toHaveCount(0)

  expect(pageErrors).toEqual([])
})

test('adds corners through an accessible keyboard control', async ({ page }) => {
  await createRoomProject(page, 'Accessible Corners')
  await page.getByRole('button', { name: 'Edit room corners', exact: true }).click()
  const add = page.getByRole('button', { name: /Add corner to .* between corners 1 and 2/ })
  await expect(add).toBeVisible()
  await add.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.plan-vertex')).toHaveCount(5)
})

test('selects and deletes a corner from the keyboard', async ({ page }) => {
  test.setTimeout(90_000)
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await createRoomProject(page, 'Keyboard Corners')
  await page.getByRole('button', { name: 'Edit room corners', exact: true }).click()
  await expect(page.locator('.plan-vertex')).toHaveCount(4)

  await page.locator('.plan-vertex').nth(1).focus()
  await expect(page.locator('.plan-vertex.selected')).toHaveCount(1)
  await expect(page.locator('.plan-vertex').nth(1)).toHaveAttribute('aria-label', /selected/)

  await page.keyboard.press('Delete')
  await expect(page.locator('.plan-vertex')).toHaveCount(3)

  const after = await readRoom(page)
  expect(after.vertices).toHaveLength(3)
  expect(after.rooms).toBe(1)
  expect(pageErrors).toEqual([])
})

test('refuses a corner drag that would make the outline cross itself', async ({ page }) => {  test.setTimeout(90_000)

  await createRoomProject(page, 'Crossing Corners')
  await page.getByRole('button', { name: 'Edit room corners', exact: true }).click()
  await expect(page.locator('.plan-vertex')).toHaveCount(4)

  // Vertices are stored top-left, top-right, bottom-right, bottom-left. Drag
  // the top-left corner just past the right-hand wall, level with the middle
  // of that wall: the closing edge then cuts through the wall, a bow-tie.
  const topLeft = await page.locator('.plan-vertex').nth(0).boundingBox()
  const topRight = await page.locator('.plan-vertex').nth(1).boundingBox()
  const bottomRight = await page.locator('.plan-vertex').nth(2).boundingBox()
  expect(topLeft).not.toBeNull()
  expect(topRight).not.toBeNull()
  expect(bottomRight).not.toBeNull()
  if (!topLeft || !topRight || !bottomRight) return

  const targetX = topRight.x + topRight.width / 2 + 12
  const targetY = topRight.y + (bottomRight.y - topRight.y) * 0.62

  await page.mouse.move(topLeft.x + topLeft.width / 2, topLeft.y + topLeft.height / 2)
  await page.mouse.down()
  await page.mouse.move(targetX, targetY, { steps: 12 })
  await page.mouse.move(targetX + 24, targetY - 12)
  await page.waitForTimeout(120)
  await page.mouse.up()

  const afterDrag = await readRoom(page)
  expect(afterDrag.vertices).toHaveLength(4)
  expect(afterDrag.message).toContain('cross')
  expect(afterDrag.rooms).toBe(1)
})
