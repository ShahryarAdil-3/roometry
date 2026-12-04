import { expect, test, type Page } from '@playwright/test'

const readMetricsUtils = async (page: Page) =>
  page.evaluate(async () => {
    const metricsPath = '/src/utils/designMetrics.js'
    const metrics = await import(metricsPath) as typeof import('../src/utils/designMetrics')

    const rectangle: [number, number][] = [[0, 0], [8, 0], [8, 6], [0, 6]]
    const lShape: [number, number][] = [[0, 0], [8, 0], [8, 3], [3, 3], [3, 6], [0, 6]]
    const rates = { floorRate: 120, wallRate: 85 }

    return {
      rectangle: metrics.getRoomMetrics(rectangle, rates),
      lShape: metrics.getRoomMetrics(lShape, rates),
      total: metrics.sumRoomMetrics([
        metrics.getRoomMetrics(rectangle, rates),
        metrics.getRoomMetrics(lShape, rates),
      ]),
      free: metrics.getRoomMetrics(lShape, { floorRate: 0, wallRate: 0 }),
      money: [
        metrics.formatMoney(8140, '£'),
        metrics.formatMoney(8140, 'USD'),
        metrics.formatMoney(0, '£'),
      ],
    }
  })

const readDesignStore = async (page: Page) =>
  page.evaluate(async () => {
    const storePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(storePath) as typeof import('../src/store/useSceneStore')
    return useSceneStore.getState().designMetrics
  })

test('computes area, wall length and cost from room outlines', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')

  const result = await readMetricsUtils(page)

  expect(result.rectangle.area).toBeCloseTo(48, 5)
  expect(result.rectangle.wallLength).toBeCloseTo(28, 5)
  expect(result.rectangle.cost).toBeCloseTo(8140, 5)

  expect(result.lShape.area).toBeCloseTo(33, 5)
  expect(result.lShape.wallLength).toBeCloseTo(28, 5)
  expect(result.lShape.cost).toBeCloseTo(6340, 5)

  expect(result.total.area).toBeCloseTo(81, 5)
  expect(result.total.wallLength).toBeCloseTo(56, 5)
  expect(result.total.cost).toBeCloseTo(14480, 5)

  expect(result.free.cost).toBe(0)
  expect(result.money).toEqual(['£8,140', 'USD 8,140', '£0'])
})

test('clamps design rates and keeps them out of undo history', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')

  expect(await readDesignStore(page)).toEqual({
    currency: '£',
    floorRate: 120,
    wallRate: 85,
  })

  const result = await page.evaluate(async () => {
    const storePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(storePath) as typeof import('../src/store/useSceneStore')
    const before = useSceneStore.getState().history.past.length
    useSceneStore.getState().setDesignMetrics({
      currency: '  USD  ',
      floorRate: -5,
      wallRate: 2.345,
    })
    const after = useSceneStore.getState().history.past.length
    const persisted = JSON.parse(window.localStorage.getItem('roometry-scene') ?? '{}')
    return {
      designMetrics: useSceneStore.getState().designMetrics,
      historyBefore: before,
      historyAfter: after,
      persisted: persisted.state?.designMetrics,
    }
  })

  expect(result.designMetrics).toEqual({
    currency: 'USD',
    floorRate: 0,
    wallRate: 2.35,
  })
  expect(result.historyAfter).toBe(result.historyBefore)
  expect(result.persisted).toEqual(result.designMetrics)
})

test('shows live room costs and updates them as rates and walls change', async ({ page }) => {
  test.setTimeout(90_000)

  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  await page.getByPlaceholder('My Living Room').fill('Metric Room')
  const numericFields = page.locator('.modal-form input[type="number"]')
  await numericFields.nth(0).fill('8')
  await numericFields.nth(1).fill('7')
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()
  await expect(page).toHaveURL(/\/app\/room_/)

  await page.getByRole('button', { name: 'More tools: doors, windows, room shape' }).click()
  await page.getByText('Design metrics', { exact: true }).click()
  const row = page.locator('.metrics-table tbody tr').first()
  await expect(row).toContainText('Metric Room')
  await expect(row).toContainText('56 m²')
  await expect(row).toContainText('30 m')
  await expect(row).toContainText('£9,270')
  await expect(page.locator('.metrics-total strong')).toHaveText('£9,270')

  await page.getByLabel(/Floor rate/).fill('100')
  await expect(row).toContainText('£8,150')

  await page.getByLabel('Currency').fill('€')
  await page.getByLabel('Currency').press('Tab')
  await expect(row).toContainText('€8,150')

  await page.evaluate(async () => {
    const storePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(storePath) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().setSelectedRoomDimensions({ width: 10 })
  })
  await expect(row).toContainText('70 m²')
  await expect(row).toContainText('34 m')
  await expect(row).toContainText('€9,890')
  await expect(page.locator('.metrics-total strong')).toHaveText('€9,890')
})
