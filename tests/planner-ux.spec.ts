import { expect, test, type Page } from '@playwright/test'

const seedRooms = [
  { id: 'room-a', name: 'Room A', x: -6, z: -2, width: 4, depth: 4, height: 2.8 },
  { id: 'room-b', name: 'Room B', x: 2, z: -2, width: 4, depth: 4, height: 2.8 },
]

const seedProject = (page: Page) =>
  page.addInitScript((rooms) => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
    window.localStorage.setItem('roometry_guest_rooms', JSON.stringify([
      {
        id: 'room_seed_1',
        name: 'UX Studio',
        createdAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-01T10:00:00.000Z',
        roomCount: rooms.length,
        floorPlan: {
          rooms,
          canvas: { width: 18, depth: 14 },
          selectedRoomId: 'room-a',
        },
        snapshot: {
          floorPlan: {
            rooms,
            canvas: { width: 18, depth: 14 },
            selectedRoomId: 'room-a',
          },
          furniture: [],
        },
      },
    ]))
  }, seedRooms)

const readState = (page: Page) =>
  page.evaluate(async () => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    const state = useSceneStore.getState()
    return {
      rooms: state.floorPlan.rooms.map((room) => ({
        id: room.id,
        x: room.x,
        z: room.z,
        width: room.width,
        depth: room.depth,
        doors: room.doors,
        windows: room.windows,
      })),
      constraint: state.floorPlan.constraintMessage,
    }
  })

const openEditor = async (page: Page) => {
  await page.goto('/dashboard')
  await page.locator('.project-card').first().click()
  await expect(page).toHaveURL(/\/app\/room_seed_1$/)
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
}

test('openings accept negative offsets, flush presets and direct delete', async ({ page }) => {
  await seedProject(page)
  await openEditor(page)

  await page.getByRole('button', { name: 'More tools: doors, windows, room shape' }).click()
  const doorsSection = page.locator('details.control-section').filter({ hasText: 'Doors' })
  const windowsSection = page.locator('details.control-section').filter({ hasText: 'Windows' })

  await doorsSection.locator('summary').click()
  await doorsSection.getByLabel('Offset').fill('-1.2')
  await page.getByRole('button', { name: 'Add Door (north)' }).click()

  let state = await readState(page)
  expect(state.rooms[0].doors).toHaveLength(1)
  expect(state.rooms[0].doors[0].offset).toBeCloseTo(-1.2, 5)
  await expect(page.locator('.plan-door')).toHaveCount(1)

  // Square room 4 m wide, 1 m door: flush offset is ±1.5 m.
  await doorsSection.getByRole('button', { name: 'Start', exact: true }).click()
  state = await readState(page)
  expect(state.rooms[0].doors[0].offset).toBeCloseTo(-1.5, 5)

  await doorsSection.getByRole('button', { name: 'End', exact: true }).click()
  state = await readState(page)
  expect(state.rooms[0].doors[0].offset).toBeCloseTo(1.5, 5)

  await page.getByRole('button', { name: 'Delete north door' }).click()
  state = await readState(page)
  expect(state.rooms[0].doors).toHaveLength(0)

  await windowsSection.locator('summary').click()
  await windowsSection.getByLabel('Offset').fill('-1.2')
  await page.getByRole('button', { name: 'Add Window (north)' }).click()

  state = await readState(page)
  expect(state.rooms[0].windows).toHaveLength(1)
  expect(state.rooms[0].windows[0].offset).toBeCloseTo(-1.2, 5)
  await expect(page.locator('.plan-window')).toHaveCount(1)

  await page.getByRole('button', { name: 'Delete north window' }).click()
  state = await readState(page)
  expect(state.rooms[0].windows).toHaveLength(0)
  await expect(page.locator('.plan-window')).toHaveCount(0)

  await expect(page.locator('.canvas-constraint-toast')).toHaveCount(0)
})

test('dragging a room into a neighbour settles flush without a blocking dialog', async ({ page }) => {
  await seedProject(page)
  await openEditor(page)

  const roomA = page.locator('.plan-room-fill').first()
  const roomB = page.locator('.plan-room-fill').nth(1)
  const boxA = await roomA.boundingBox()
  const boxB = await roomB.boundingBox()
  expect(boxA).not.toBeNull()
  expect(boxB).not.toBeNull()

  const startX = boxA!.x + boxA!.width / 2
  const startY = boxA!.y + boxA!.height / 2
  // Push A's right edge 5 px past B's left edge: close enough for the snap
  // guides, overlapping enough that a plain reject would block the move.
  const targetX = startX + (boxB!.x - (boxA!.x + boxA!.width)) + 5

  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(targetX, startY, { steps: 10 })
  await page.mouse.up()

  const state = await readState(page)
  const movedA = state.rooms.find((room) => room.id === 'room-a')!
  expect(movedA.x + movedA.width).toBeCloseTo(2, 1)
  expect(state.constraint).toBeNull()
  await expect(page.locator('.planner-modal-overlay')).toHaveCount(0)
  await expect(page.locator('.canvas-constraint-toast')).toHaveCount(0)
})
