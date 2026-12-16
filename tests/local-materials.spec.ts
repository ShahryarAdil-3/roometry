import { expect, test } from '@playwright/test'

// These regressions catch remote texture fetching and lost material ID/UV settings.
test('physical UVs retain density across surfaces and rotate without stretching', async ({ page }) => {
  await page.goto('/dashboard')
  const result = await page.evaluate(async () => {
    const path = '/src/utils/materialLibrary.js'
    try {
      const { physicalUv, isLocalAssetPath } = await import(path)
      return { a: physicalUv(4, 2, [2, 1], 1, 0), b: physicalUv(4, 2, [2, 1], 2, 0),
        rotated: physicalUv(2, 0, [2, 1], 1, 90),
        safe: ['/materials/wood/albedo.jpg', '//bad.test/a.jpg', '/materials/../bad.jpg', '/materials/%2e%2e/bad.jpg', 'https://bad.test/a.jpg'].map(isLocalAssetPath) }
    } catch { return null }
  })
  expect(result).not.toBeNull()
  expect(result!.a).toEqual([2, 2])
  expect(result!.b).toEqual([1, 1])
  expect(result!.rotated[0]).toBeCloseTo(0)
  expect(result!.rotated[1]).toBeCloseTo(2)
  expect(result!.safe).toEqual([true, false, false, false, false])
})
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('roometry_guest_mode', 'true'))
  await page.goto('/dashboard')
})

test('material edits reject remote textures and preserve local library settings through saves', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(path)
    const before = useSceneStore.getState().documentRevision
    useSceneStore.getState().setFloorMaterial({ textureUrl: 'https://example.com/remote.jpg' })
    const remote = useSceneStore.getState().floor.textureUrl
    useSceneStore.getState().setFloorMaterial({ materialId: 'wood-oak', textureScale: 2, textureRotation: 90 })
    const state = useSceneStore.getState()
    const snapshotPath = '/src/utils/projectSnapshot.js'
    const { createProjectSnapshot, applyProjectSnapshot } = await import(snapshotPath)
    const snapshot = createProjectSnapshot(state)
    applyProjectSnapshot(snapshot)
    return { remote, material: useSceneStore.getState().floor, revision: state.documentRevision - before,
      persisted: JSON.parse(localStorage.getItem('roometry-scene')!).state.floor }
  })
  expect(result.remote).toBeUndefined()
  expect(result.material).toMatchObject({ materialId: 'wood-oak', textureScale: 2, textureRotation: 90 })
  expect(result.persisted.materialId).toBe('wood-oak')
  expect(result.revision).toBeGreaterThan(0)
})

test('legacy remote textures cannot return on snapshot restore', async ({ page }) => {
  const material = await page.evaluate(async () => {
    const path = '/src/utils/projectSnapshot.js'
    const { applyProjectSnapshot } = await import(path)
    const storePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(storePath)
    applyProjectSnapshot({ floor: { color: '#abcdef', textureUrl: '//example.com/map.jpg' },
      walls: { north: { textureUrl: 'https://example.com/wall.jpg' } } })
    return { floor: useSceneStore.getState().floor, north: useSceneStore.getState().walls.north }
  })
  expect(material.floor.color).toBe('#abcdef')
  expect(material.floor.textureUrl).toBeUndefined()
  expect(material.north.textureUrl).toBeUndefined()
})
