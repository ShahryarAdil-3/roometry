import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/storage-agent-test', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Storage boundary tests</title>' }))
  await page.goto('/storage-agent-test')
})

test('guest mutations use latest data and rename changes metadata only', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/utils/projectStorage.js'
    const api = await import(path).catch(() => null)
    if (!api) return { available: false }
    const key = 'roometry_guest_rooms'
    api.writeGuestProjects([{ id: 'a', name: 'Before', snapshot: { floor: { color: '#123456' } }, createdAt: 'old' }])
    api.upsertGuestProject({ id: 'b', name: 'Other', snapshot: { furniture: [] } })
    const latest = api.readGuestProjects()
    latest.find((project: { id: string }) => project.id === 'a').snapshot.floor.color = '#abcdef'
    window.localStorage.setItem(key, JSON.stringify(latest))
    const renamed = api.renameGuestProject('a', 'After')
    api.deleteGuestProject('b')
    return { available: true, renamed, projects: api.readGuestProjects() }
  })
  expect(result.available).toBe(true)
  expect(result.renamed).toMatchObject({ id: 'a', name: 'After', createdAt: 'old', snapshot: { floor: { color: '#abcdef' } } })
  expect(result.projects).toHaveLength(1)
  expect(result.projects[0]).toEqual(result.renamed)
})

test('corrupt guest storage and quota failures preserve saved bytes and throw', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/utils/projectStorage.js'
    const api = await import(path).catch(() => null)
    if (!api) return { available: false }
    const key = 'roometry_guest_rooms'
    const failures = ['{broken', 'null', '{}', '[null]'].map((raw) => {
      localStorage.setItem(key, raw)
      let error = ''
      try { api.deleteGuestProject('a') } catch (caught) { error = String(caught) }
      return { error, preserved: localStorage.getItem(key) === raw }
    })
    localStorage.setItem(key, '[{"id":"a","name":"Original"}]')
    const original = Storage.prototype.setItem
    let quota = ''
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
    try { api.renameGuestProject('a', 'Lost') } catch (caught) { quota = String(caught) }
    finally { Storage.prototype.setItem = original }
    return { available: true, failures, quota, name: api.readGuestProjects()[0].name }
  })
  expect(result.available).toBe(true)
  expect(result.failures?.every((entry: { error: string, preserved: boolean }) => entry.preserved && /guest|saved|project/i.test(entry.error))).toBe(true)
  expect(result.quota).toMatch(/quota|storage.*full|space/i)
  expect(result.name).toBe('Original')
})

test('cache hydration ignores malformed fields and cannot overwrite store actions', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(path)
    const options = useSceneStore.persist.getOptions()
    const current = useSceneStore.getState()
    const malformed = { furniture: null, floor: null, walls: [], firstPerson: null, resetScene: null, importedModels: [null, { id: 'bad', name: 'bad', url: 'https://evil.invalid/a.glb' }], floorPlan: { rooms: [null, 42, []], canvas: null } }
    let error = ''
    let merged, migrated
    try { merged = options.merge(malformed, current); migrated = await options.migrate(malformed, 6) } catch (caught) { error = String(caught) }
    return { error, action: typeof merged?.resetScene, furniture: merged?.furniture, rooms: merged?.floorPlan.rooms, floor: merged?.floor, models: merged?.importedModels, migratedRooms: migrated?.floorPlan.rooms }
  })
  expect(result.error).toBe('')
  expect(result.action).toBe('function')
  expect(result.furniture).toEqual([])
  expect(result.rooms).toEqual([])
  expect(result.models).toEqual([])
  expect(result.floor.color).toBe('#8b6f52')
  expect(result.migratedRooms).toEqual([])
})

test('cache storage errors stay observable but do not throw or roll back scene edits', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/store/useSceneStore.ts'
    const api = await import(path)
    const store = api.useSceneStore
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
    let thrown = ''
    try { store.getState().setFloorMaterial({ color: '#abcdef' }) } catch (caught) { thrown = String(caught) }
    const error = store.getState().storageError ?? api.getSceneStorageError?.()
    Storage.prototype.setItem = original
    store.getState().setFloorMaterial({ color: '#123456' })
    return { thrown, error, color: store.getState().floor.color, recovered: store.getState().storageError ?? api.getSceneStorageError?.() }
  })
  expect(result.thrown).toBe('')
  expect(result.error).toMatch(/cache|storage|space/i)
  expect(result.color).toBe('#123456')
  expect(result.recovered).toBeNull()
})

test('model library removal and reset undo restore linked furniture and models together', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/store/useSceneStore.ts'
    const { useSceneStore: store } = await import(path)
    store.getState().resetScene(); store.getState().clearHistory()
    store.getState().addImportedModel({ id: 'sample', name: 'Chair', url: '/models/sample-chair.glb' })
    const addedRevision = store.getState().documentRevision
    store.getState().addFurniture({ id: 'chair', type: 'custom', roomId: null, modelId: 'sample', position: [0, 0.5, 0], rotation: [0, 0, 0], scale: [1, 1, 1] })
    store.getState().removeImportedModel('sample')
    const removed = { models: store.getState().importedModels.length, furniture: store.getState().furniture.length }
    store.getState().undo()
    const undo = { models: store.getState().importedModels.length, furniture: store.getState().furniture.length }
    store.getState().resetScene(); store.getState().undo()
    return { addedRevision, removed, undo, resetUndo: { models: store.getState().importedModels.length, furniture: store.getState().furniture.length } }
  })
  expect(result.addedRevision).toBe(1)
  expect(result.removed).toEqual({ models: 0, furniture: 0 })
  expect(result.undo).toEqual({ models: 1, furniture: 1 })
  expect(result.resetUndo).toEqual({ models: 1, furniture: 1 })
})

test('sunlight and metrics dirty the document without undo; animation ticks stay transient', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/store/useSceneStore.ts'
    const { useSceneStore: store } = await import(path)
    store.getState().resetScene(); store.getState().clearHistory()
    store.getState().setSunlight({ latitude: 20 })
    store.getState().setDesignMetrics({ floorRate: 55 })
    const edited = store.getState().documentRevision
    store.getState().setSunlight({ animate: true })
    store.getState().setSunlight({ timeMinutes: 800 })
    return { edited, afterTicks: store.getState().documentRevision, history: store.getState().history.past.length }
  })
  expect(result).toEqual({ edited: 2, afterTicks: 2, history: 0 })
})

test('room IDs cannot collide and insertion validates rotated physical footprints', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/store/useSceneStore.ts'
    const { useSceneStore: store } = await import(path)
    store.getState().resetScene(); store.getState().clearHistory()
    const original = Date.now
    Date.now = () => 100
    const template = { x: -4, z: -2, width: 4, depth: 4, height: 3, wallThickness: 0.12 }
    const a = store.getState().createRoom(template)
    const b = store.getState().createRoom({ ...template, x: 0 })
    const duplicate = store.getState().createRoom({ ...template, id: a, x: 4 })
    Date.now = original
    const base = { type: 'chair', roomId: a, position: [1.4, 0.5, 0], rotation: [0, Math.PI / 4, 0], scale: [1.2, 1, 1.2] }
    store.getState().addFurniture({ ...base, id: 'outside' })
    store.getState().addFurniture({ ...base, id: 'inside', position: [0, 0.5, 0] })
    store.getState().addFurniture({ ...base, id: 'small', position: [1.9, 0.05, 0], scale: [0.1, 0.1, 0.1] })
    return { a, b, duplicate, ids: store.getState().furniture.map((item: { id: string }) => item.id) }
  })
  expect(result.a).not.toBe(result.b)
  expect(result.duplicate).toBeNull()
  expect(result.ids).toEqual(['inside', 'small'])
})
