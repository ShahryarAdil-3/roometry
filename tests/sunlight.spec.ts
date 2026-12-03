import { expect, test, type Page } from '@playwright/test'

const readSunUtils = async (page: Page) =>
  page.evaluate(async () => {
    const sunPath = '/src/utils/sunPosition.js'
    const sun = await import(sunPath) as typeof import('../src/utils/sunPosition')

    const juneNoon = sun.getSunPosition({ latitude: 51.5, date: '2026-06-21', timeMinutes: 720 })
    const juneMorning = sun.getSunPosition({ latitude: 51.5, date: '2026-06-21', timeMinutes: 480 })
    const juneMidnight = sun.getSunPosition({ latitude: 51.5, date: '2026-06-21', timeMinutes: 0 })
    const decemberSouth = sun.getSunPosition({ latitude: -33.9, date: '2026-12-21', timeMinutes: 720 })
    const vector = sun.sunVector(juneNoon, 10)

    return {
      juneNoon,
      juneMorning,
      juneMidnight,
      decemberSouth,
      vector,
      vectorLength: Math.hypot(vector[0], vector[1], vector[2]),
      noonIntensity: sun.sunIntensity(juneNoon.elevationDeg),
      nightIntensity: sun.sunIntensity(juneMidnight.elevationDeg),
      clock: [sun.formatClock(0), sun.formatClock(870), sun.formatClock(1439)],
    }
  })

const readStore = async (page: Page) =>
  page.evaluate(async () => {
    const storePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(storePath) as typeof import('../src/store/useSceneStore')
    const state = useSceneStore.getState()
    return {
      sunlight: state.sunlight,
      selectedRoomId: state.floorPlan.selectedRoomId,
      rooms: state.floorPlan.rooms.length,
    }
  })

test('computes solar elevation and azimuth through the day', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')

  const sun = await readSunUtils(page)

  // Summer solstice at London: the sun reaches about 62 degrees at noon.
  expect(sun.juneNoon.dayOfYear).toBe(172)
  expect(sun.juneNoon.elevationDeg).toBeGreaterThan(61)
  expect(sun.juneNoon.elevationDeg).toBeLessThan(63)
  expect(sun.juneNoon.azimuthDeg).toBeGreaterThan(177)
  expect(sun.juneNoon.azimuthDeg).toBeLessThan(183)

  // 08:00 local solar time puts the sun in the eastern half of the sky.
  expect(sun.juneMorning.elevationDeg).toBeGreaterThan(30)
  expect(sun.juneMorning.azimuthDeg).toBeGreaterThan(60)
  expect(sun.juneMorning.azimuthDeg).toBeLessThan(130)

  expect(sun.juneMidnight.elevationDeg).toBeLessThan(0)

  // Southern-hemisphere summer: the noon sun sits high in the north.
  expect(sun.decemberSouth.elevationDeg).toBeGreaterThan(75)
  expect(sun.decemberSouth.azimuthDeg).toBeGreaterThan(355)

  // The light vector points toward the sun and is unit length.
  expect(sun.vector[1]).toBeCloseTo(10 * Math.sin((sun.juneNoon.elevationDeg * Math.PI) / 180), 5)
  expect(sun.vectorLength).toBeCloseTo(10, 5)

  expect(sun.noonIntensity).toBeGreaterThan(1)
  expect(sun.nightIntensity).toBe(0)
  expect(sun.clock).toEqual(['00:00', '14:30', '23:59'])
})

test('clamps sunlight settings and persists them outside undo history', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')

  const initial = await readStore(page)
  expect(initial.sunlight).toEqual({
    enabled: false,
    latitude: 51.5,
    date: '2026-06-21',
    timeMinutes: 720,
    animate: false,
  })

  const result = await page.evaluate(async () => {
    const storePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(storePath) as typeof import('../src/store/useSceneStore')
    const before = useSceneStore.getState().history.past.length
    useSceneStore.getState().setSunlight({
      enabled: true,
      latitude: 120,
      timeMinutes: 1500.6,
      date: 'not-a-date',
      animate: true,
    })
    const after = useSceneStore.getState().history.past.length
    const persisted = JSON.parse(window.localStorage.getItem('roometry-scene') ?? '{}')
    return {
      sunlight: useSceneStore.getState().sunlight,
      historyBefore: before,
      historyAfter: after,
      persisted: persisted.state?.sunlight,
    }
  })

  expect(result.sunlight).toEqual({
    enabled: true,
    latitude: 90,
    date: '2026-06-21',
    timeMinutes: 1439,
    animate: true,
  })
  expect(result.historyAfter).toBe(result.historyBefore)
  expect(result.persisted).toEqual(result.sunlight)
})

test('drives the 3D sun from the sidebar controls', async ({ page }) => {
  test.setTimeout(90_000)

  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  await page.getByPlaceholder('My Living Room').fill('Sunlight Study')
  const numericFields = page.locator('.modal-form input[type="number"]')
  await numericFields.nth(0).fill('8')
  await numericFields.nth(1).fill('7')
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()
  await expect(page).toHaveURL(/\/app\/room_/)

  await page.getByRole('button', { name: '3D Visualize', exact: true }).click()
  const stage = page.locator('.editor-canvas-stage')
  await expect(stage).toHaveAttribute('data-renderer-ready', 'true', { timeout: 30_000 })
  await expect(stage).toHaveAttribute('data-sunlight', 'off')

  await page.getByText('Sunlight study', { exact: true }).click()
  const enable = page.getByLabel('Enable sunlight study')
  await enable.check()

  await expect(stage).toHaveAttribute('data-sunlight', 'on')
  const noonElevation = Number(await stage.getAttribute('data-sun-elevation'))
  expect(noonElevation).toBeGreaterThan(61)

  await page.getByLabel('Date').fill('2026-12-21')
  await expect.poll(async () => Number(await stage.getAttribute('data-sun-elevation'))).toBeLessThan(17)
  expect(Number(await stage.getAttribute('data-sun-elevation'))).toBeGreaterThan(13)

  await page.locator('.sun-time-slider').focus()
  await page.keyboard.press('Home')
  await expect(stage).toHaveAttribute('data-sun-time', '0')
  await expect(page.getByText('Sun below the horizon', { exact: false })).toBeVisible()
  expect(Number(await stage.getAttribute('data-sun-elevation'))).toBeLessThan(0)

  await page.getByLabel('Animate the sunlight sweep').check()
  const startTime = Number(await stage.getAttribute('data-sun-time'))
  await expect
    .poll(async () => Number(await stage.getAttribute('data-sun-time')), { timeout: 5_000 })
    .toBeGreaterThan(startTime)
  await page.getByLabel('Animate the sunlight sweep').uncheck()
})
