import { expect, test } from '@playwright/test'

test('fixture light budgets exclude disabled lamps and use stable bounded shadows', async ({ page }) => {
  await page.goto('/dashboard')
  const result = await page.evaluate(async () => {
    const path = '/src/utils/lighting.js'
    try {
      const { selectFixtureLights, sanitizeFixtureLight, getFixturePlacementHeight } = await import(path)
      const items = Array.from({ length: 12 }, (_, i) => ({ id: String(i), catalogId: 'floor-lamp', type: 'floorLamp', light: { enabled: i !== 0, intensity: 40, temperature: 2700 } }))
      const catalog = [{ id: 'floor-lamp', light: { kind: 'floor', mount: 'floor', bulb: [0, 0.4, 0], intensity: 40, temperature: 2700 } }]
      const lights = selectFixtureLights(items, catalog)
      return { ids: lights.map((entry: { item: { id: string } }) => entry.item.id), shadows: lights.filter((entry: { castShadow: boolean }) => entry.castShadow).length,
        light: sanitizeFixtureLight({ enabled: false, intensity: -5, temperature: 9900 }),
        ceilingY: getFixturePlacementHeight({ light: { mount: 'ceiling' } }, 3, [0.4, 0.8, 0.4]),
        tableY: getFixturePlacementHeight({ light: { mount: 'surface' } }, 3, [0.4, 0.6, 0.4], 0.75) }
    } catch { return null }
  })
  expect(result).not.toBeNull()
  expect(result!.ids).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'])
  expect(result!.shadows).toBe(3)
  expect(result!.light).toMatchObject({ enabled: false, intensity: 0, temperature: 6500 })
  expect(result!.ceilingY).toBeCloseTo(2.6)
  expect(result!.tableY).toBeCloseTo(1.05)
})

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('roometry_guest_mode', 'true'))
  await page.goto('/dashboard')
})

test('lighting is off by default and exposure controls persist without consuming undo', async ({ page }) => {
  const initial = await page.evaluate(async () => {
    const path = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(path)
    return useSceneStore.getState().lighting
  })
  expect(initial).toMatchObject({ enabled: false, exposure: 1, toneMapping: 'aces' })
  const result = await page.evaluate(async () => {
    const path = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(path)
    const before = useSceneStore.getState().history.past.length
    useSceneStore.getState().setLighting({ enabled: true, exposure: 99, daylightIntensity: -1, toneMapping: 'invalid' })
    const state = useSceneStore.getState()
    const snapshotPath = '/src/utils/projectSnapshot.js'
    const { createProjectSnapshot, applyProjectSnapshot } = await import(snapshotPath)
    const snapshot = createProjectSnapshot(state)
    applyProjectSnapshot(snapshot)
    return { lighting: useSceneStore.getState().lighting, history: state.history.past.length - before,
      dirty: state.documentRevision, persisted: JSON.parse(localStorage.getItem('roometry-scene')!).state.lighting }
  })
  expect(result.lighting).toMatchObject({ enabled: true, exposure: 3, daylightIntensity: 0, toneMapping: 'aces' })
  expect(result.persisted).toEqual(result.lighting)
  expect(result.history).toBe(0)
  expect(result.dirty).toBeGreaterThan(0)
})

test('fixture controls and catalog references survive project round trips and undo', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(path)
    useSceneStore.getState().addFurniture({ id: 'lamp', type: 'floorLamp', roomId: null,
      position: [0, 0.8, 0], scale: [0.4, 1.6, 0.4], rotation: [0, 0, 0], catalogId: 'floor-lamp',
      light: { enabled: true, intensity: 40, temperature: 2700 } })
    useSceneStore.getState().updateFurniture('lamp', { light: { enabled: false, intensity: 80, temperature: 6500 } })
    const snapshotPath = '/src/utils/projectSnapshot.js'
    const { createProjectSnapshot, applyProjectSnapshot } = await import(snapshotPath)
    const snapshot = createProjectSnapshot(useSceneStore.getState())
    const updated = snapshot.furniture[0]
    useSceneStore.getState().undo()
    const undone = useSceneStore.getState().furniture[0]
    applyProjectSnapshot(snapshot)
    return { updated, undone, restored: useSceneStore.getState().furniture[0] }
  })
  expect(result.updated).toMatchObject({ catalogId: 'floor-lamp', light: { enabled: false, intensity: 80, temperature: 6500 } })
  expect(result.undone.light.enabled).toBe(true)
  expect(result.restored).toEqual(result.updated)
})
