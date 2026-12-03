import { expect, test } from '@playwright/test'

// No production Firebase configuration or network is used by these tests.
test.beforeEach(async ({ page }) => {
  const transformedService = await (await page.request.get('/src/firebase/projects.js')).text()
  const firestoreUrl = transformedService.match(/from "([^"]*firebase_firestore\.js[^"]*)"/)![1]
  await page.route('**/src/firebase/firebase.js*', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `import { initializeApp } from '/node_modules/.vite/deps/firebase_app.js';
      import * as sdk from '${firestoreUrl}';
      export const db = sdk.getFirestore(initializeApp({projectId:'demo-roometry-boundary',apiKey:'dummy',appId:'dummy'}, 'boundary'));
      await sdk.disableNetwork(db);
      export { sdk };
      export const auth = null;
      export const firebaseConfigError = 'Offline test';`,
  }))
  await page.route('https://**/*', (route) => route.abort())
  await page.route('**/storage-agent-test', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Storage boundary tests</title>' }))
  await page.goto('/storage-agent-test')
})

test('snapshots are complete, detached, and replace previous project defaults', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/utils/projectSnapshot.js'
    const api = await import(path).catch(() => null)
    if (!api) return { available: false }
    const storePath = performance.getEntriesByType('resource').map(entry => entry.name)
      .find(url => new URL(url).pathname === '/src/store/useSceneStore.ts')!
    const { useSceneStore } = await import(storePath)
    const state = useSceneStore.getState()
    state.resetScene()
    state.addImportedModel({ id: 'sample', name: 'Chair', url: '/models/sample-chair.glb' })
    state.setSunlight({ enabled: true, latitude: 12 })
    state.setDesignMetrics({ currency: 'USD', floorRate: 42 })
    state.setFloorMaterial({ textureUrl: '/old-texture.png' })
    const saved = api.createProjectSnapshot(useSceneStore.getState())
    saved.floor.color = '#123456'
    const detached = useSceneStore.getState().floor.color !== saved.floor.color
    api.applyProjectSnapshot({ floor: { color: '#abcdef' }, floorPlan: { rooms: [] } })
    const replaced = api.createProjectSnapshot(useSceneStore.getState())
    api.applyProjectSnapshot(saved)
    return { available: true, saved, detached, replaced, restored: api.createProjectSnapshot(useSceneStore.getState()) }
  })
  expect(result.available).toBe(true)
  expect(result.detached).toBe(true)
  expect(result.saved).toMatchObject({ importedModels: [{ id: 'sample' }], sunlight: { latitude: 12 }, designMetrics: { floorRate: 42 }, floorPlan: { constraintMessage: null } })
  expect(result.replaced).toMatchObject({ furniture: [], importedModels: [], sunlight: { enabled: false, latitude: 51.5 }, designMetrics: { currency: '£', floorRate: 120 }, floor: { color: '#abcdef' } })
  expect(result.replaced.floor.textureUrl).toBeUndefined()
  expect(result.restored).toEqual(result.saved)
})

test('initial defaults are independent even for nested camera tuples', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/store/useSceneStore.ts'
    const { createInitialSceneData } = await import(path)
    const a = createInitialSceneData()
    a.cameraPresets.orbit.position[0] = 100
    return createInitialSceneData().cameraPresets.orbit.position[0]
  })
  expect(result).toBe(5)
})

test('malformed snapshots and unsafe model URLs leave the current design untouched', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/utils/projectSnapshot.js'
    const api = await import(path).catch(() => null)
    if (!api) return { available: false }
    const storePath = performance.getEntriesByType('resource').map(entry => entry.name)
      .find(url => new URL(url).pathname === '/src/store/useSceneStore.ts')!
    const { useSceneStore } = await import(storePath)
    const before = api.createProjectSnapshot(useSceneStore.getState())
    const invalid = [[], new Date(), { furniture: null }, { floorPlan: { rooms: [null] } },
      { floorPlan: { rooms: [{ id: 'r', vertices: [[0, 0], ['bad', 2], [3, 3]] }] } },
      { importedModels: [{ id: 'evil', name: 'evil', url: 'https://attacker.invalid/model.glb' }] },
      { furniture: [{ id: 'f', type: 'custom', modelId: 'https://attacker.invalid/model.glb', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }] },
      { floorPlan: { rooms: [{ id: 'same' }, { id: 'same' }] } },
      { floor: { roughness: Infinity } }]
    const errors = invalid.map((value) => { try { api.applyProjectSnapshot(value); return '' } catch (error) { return String(error) } })
    return { available: true, errors, unchanged: JSON.stringify(before) === JSON.stringify(api.createProjectSnapshot(useSceneStore.getState())), nonobjects: [api.applyProjectSnapshot(null), api.applyProjectSnapshot(1)] }
  })
  expect(result.available).toBe(true)
  expect(result.errors?.every((error: string) => /snapshot|model|room|furniture/i.test(error))).toBe(true)
  expect(result.unchanged).toBe(true)
  expect(result.nonobjects).toEqual([false, false])
})

test('actual Firestore SDK accepts encoded vertices and replaces removed texture fields offline', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/utils/projectSnapshot.js'
    const api = await import(path).catch(() => null)
    if (!api) return { available: false }
    const servicePath = '/src/firebase/projects.js'
    const service = await import(servicePath)
    const firebasePath = performance.getEntriesByType('resource').map(entry => entry.name)
      .find(url => new URL(url).pathname === '/src/firebase/firebase.js')!
    const { db, sdk } = await import(firebasePath)
    const snapshot = { floor: { textureUrl: '/old.png' }, floorPlan: { rooms: [{ id: 'room', vertices: [[0, 0], [4, 0], [4, 3], [0, 3]] }] } }
    const encoded = api.encodeProjectSnapshot(snapshot)
    const decoded = api.decodeProjectSnapshot(encoded)
    const ref = sdk.doc(db, 'rooms', 'offline-project')
    const batch = sdk.writeBatch(db)
    batch.set(ref, { uid: 'owner', name: 'Before', snapshot: encoded, floorPlan: encoded.floorPlan })
    void batch.commit().catch(() => {})
    for (let i = 0; i < 50; i++) {
      try { await sdk.getDocFromCache(ref); break } catch { await new Promise((resolve) => setTimeout(resolve, 10)) }
    }
    let denied = ''
    try { await service.saveProjectSnapshot({ uid: 'other', projectId: ref.id, snapshot }) } catch (error) { denied = String(error) }
    void service.saveProjectSnapshot({ uid: 'owner', projectId: ref.id, name: 'After', snapshot: { ...snapshot, floor: { color: '#abcdef' } } }).catch(() => {})
    let saved
    for (let i = 0; i < 100; i++) {
      saved = (await sdk.getDocFromCache(ref)).data()
      if (saved.name === 'After') break
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    const fetched = await service.fetchProjectSnapshot({ uid: 'owner', projectId: ref.id })
    await sdk.terminate(db)
    return { available: true, encoded, decoded, saved, fetched, denied }
  })
  expect(result.available).toBe(true)
  expect(result.encoded.floorPlan.rooms[0].vertices).toEqual([{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }, { x: 0, z: 3 }])
  expect(result.decoded.floorPlan.rooms[0].vertices).toEqual([[0, 0], [4, 0], [4, 3], [0, 3]])
  expect(result.saved.name).toBe('After')
  expect(result.saved.snapshot.floor.textureUrl).toBeUndefined()
  expect(result.fetched.snapshot.floorPlan.rooms[0].vertices).toEqual([[0, 0], [4, 0], [4, 3], [0, 3]])
  expect(result.denied).toMatch(/permission/i)
})

test('legacy cloud documents retain a separate floor plan beside partial materials', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const servicePath = '/src/firebase/projects.js'
    const service = await import(servicePath)
    const firebasePath = performance.getEntriesByType('resource').map(entry => entry.name)
      .find(url => new URL(url).pathname === '/src/firebase/firebase.js')!
    const { db, sdk } = await import(firebasePath)
    const ref = sdk.doc(db, 'rooms', 'legacy-project')
    const floorPlan = { rooms: [{ id: 'legacy-room', x: 2, z: 3, width: 4, depth: 5 }] }
    void sdk.setDoc(ref, { uid: 'owner', snapshot: { floor: { color: '#abcdef' } }, floorPlan }).catch(() => {})
    for (let i = 0; i < 50; i++) {
      try { await sdk.getDocFromCache(ref); break } catch { await new Promise(resolve => setTimeout(resolve, 10)) }
    }
    const fetched = await service.fetchProjectSnapshot({ uid: 'owner', projectId: ref.id })
    await sdk.terminate(db)
    return fetched
  })
  expect(result.snapshot.floor.color).toBe('#abcdef')
  expect(result.snapshot.floorPlan.rooms).toEqual([{ id: 'legacy-room', x: 2, z: 3, width: 4, depth: 5 }])
  expect(result.floorPlan).toEqual(result.snapshot.floorPlan)
})

test('oversized cloud save fails before I/O without altering the scene', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/utils/projectSnapshot.js'
    const api = await import(path).catch(() => null)
    if (!api) return { available: false }
    const servicePath = '/src/firebase/projects.js'
    const { saveProjectSnapshot } = await import(servicePath)
    const storePath = performance.getEntriesByType('resource').map(entry => entry.name)
      .find(url => new URL(url).pathname === '/src/store/useSceneStore.ts')!
    const { useSceneStore } = await import(storePath)
    const before = api.createProjectSnapshot(useSceneStore.getState())
    const oversized = { importedModels: [{ id: 'big', name: 'Large chair', url: 'data:model/gltf-binary;base64,' + 'AAAA'.repeat(240_000) }] }
    let message = ''
    try { await saveProjectSnapshot({ uid: 'owner', projectId: 'not-in-cache', snapshot: oversized }) } catch (error) { message = String(error) }
    return { available: true, message, unchanged: JSON.stringify(before) === JSON.stringify(api.createProjectSnapshot(useSceneStore.getState())) }
  })
  expect(result.available).toBe(true)
  expect(result.message).toMatch(/900|too large/i)
  expect(result.message).toMatch(/model|smaller|guest/i)
  expect(result.unchanged).toBe(true)
})
