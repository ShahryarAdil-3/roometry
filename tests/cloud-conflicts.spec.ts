import { expect, test } from '@playwright/test'

// Uses the real Firestore SDK against an offline cache: no emulator or network.
test.beforeEach(async ({ page }) => {
  const transformedService = await (await page.request.get('/src/firebase/projects.js')).text()
  const firestoreUrl = transformedService.match(/from "([^"]*firebase_firestore\.js[^"]*)"/)![1]
  await page.route('**/src/firebase/firebase.js*', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `import { initializeApp } from '/node_modules/.vite/deps/firebase_app.js';
      import * as sdk from '${firestoreUrl}';
      export const db = sdk.getFirestore(initializeApp({projectId:'demo-roometry-conflicts',apiKey:'dummy',appId:'dummy'}, 'conflicts'));
      await sdk.disableNetwork(db);
      export { sdk };
      export const auth = null;
      export const firebaseConfigError = 'Offline test';`,
  }))
  await page.route('https://**/*', (route) => route.abort())
  await page.route('**/conflict-agent-test', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Conflict boundary tests</title>' }))
  await page.goto('/conflict-agent-test')
})

test('a stale baseline is rejected and another save stays intact', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const snapshotPath = '/src/utils/projectSnapshot.js'
    const api = await import(snapshotPath).catch(() => null)
    if (!api) return { available: false, conflict: null, conflictUnresolved: false, afterConflict: null, afterForce: null }
    const projectsPath = '/src/firebase/projects.js'
    const service = await import(projectsPath)
    const firebasePath = performance.getEntriesByType('resource').map((entry) => entry.name)
      .find((url) => new URL(url).pathname === '/src/firebase/firebase.js')!
    const { db, sdk } = await import(firebasePath)
    const wait = () => new Promise((resolve) => setTimeout(resolve, 10))
    const original = {
      floorPlan: { rooms: [{ id: 'room', vertices: [[0, 0], [4, 0], [4, 3], [0, 3]] }] },
      floor: { color: '#111111' },
    }
    const ref = sdk.doc(db, 'rooms', 'concurrent-project')
    void sdk.setDoc(ref, { uid: 'owner', name: 'Original', snapshot: api.encodeProjectSnapshot(original) }).catch(() => {})
    for (let i = 0; i < 50; i++) {
      try { await sdk.getDocFromCache(ref); break } catch { await wait() }
    }
    const loaded = await service.fetchProjectSnapshot({ uid: 'owner', projectId: ref.id })
    // Another device saves while this tab is open.
    void sdk.setDoc(ref, {
      uid: 'owner',
      name: 'Other tab',
      snapshot: api.encodeProjectSnapshot({ ...loaded.snapshot, floor: { color: '#222222' } }),
    }).catch(() => {})
    for (let i = 0; i < 100; i++) {
      const cached = await sdk.getDocFromCache(ref)
      if (cached.data()?.snapshot?.floor?.color === '#222222') break
      await wait()
    }
    let conflict: { code?: string; name?: string; color?: string } | null = null
    let conflictUnresolved = false
    const attempt = service.saveProjectSnapshot({
      uid: 'owner',
      projectId: ref.id,
      name: 'Mine',
      snapshot: { ...loaded.snapshot, floor: { color: '#333333' } },
      baseline: loaded.snapshot,
    }).then(() => null, (error) => error)
    // Firestore write promises stay pending while the network is disabled;
    // a conflict is rejected before the write, so it settles promptly.
    const outcome = await Promise.race([
      attempt,
      new Promise((resolve) => setTimeout(() => resolve('pending'), 500)),
    ])
    if (outcome === 'pending') conflictUnresolved = true
    else if (outcome) conflict = { code: outcome.code, name: outcome.other?.name, color: outcome.other?.snapshot?.floor?.color }
    const afterConflict = (await sdk.getDocFromCache(ref)).data()
    // Forcing (no baseline) is the explicit "Keep mine" path.
    void service.saveProjectSnapshot({
      uid: 'owner',
      projectId: ref.id,
      name: 'Mine',
      snapshot: { ...loaded.snapshot, floor: { color: '#333333' } },
    }).catch(() => {})
    let afterForce = afterConflict
    for (let i = 0; i < 100; i++) {
      afterForce = (await sdk.getDocFromCache(ref)).data()
      if (afterForce.name === 'Mine') break
      await wait()
    }
    await sdk.terminate(db)
    return { available: true, conflict, conflictUnresolved, afterConflict, afterForce }
  })
  expect(result.available).toBe(true)
  expect(result.conflict).toEqual({ code: 'project-conflict', name: 'Other tab', color: '#222222' })
  expect(result.conflictUnresolved).toBe(false)
  expect(result.afterConflict.name).toBe('Other tab')
  expect(result.afterConflict.snapshot.floor.color).toBe('#222222')
  expect(result.afterForce.name).toBe('Mine')
  expect(result.afterForce.snapshot.floor.color).toBe('#333333')
})

test('an unchanged baseline still saves normally', async ({ page }) => {
  const saved = await page.evaluate(async () => {
    const snapshotPath = '/src/utils/projectSnapshot.js'
    const api = await import(snapshotPath).catch(() => null)
    if (!api) return { available: false, id: null, name: '', color: '' }
    const projectsPath = '/src/firebase/projects.js'
    const service = await import(projectsPath)
    const firebasePath = performance.getEntriesByType('resource').map((entry) => entry.name)
      .find((url) => new URL(url).pathname === '/src/firebase/firebase.js')!
    const { db, sdk } = await import(firebasePath)
    const wait = () => new Promise((resolve) => setTimeout(resolve, 10))
    const ref = sdk.doc(db, 'rooms', 'quiet-project')
    void sdk.setDoc(ref, {
      uid: 'owner',
      name: 'Quiet',
      snapshot: api.encodeProjectSnapshot({ floor: { color: '#111111' }, floorPlan: { rooms: [] } }),
    }).catch(() => {})
    for (let i = 0; i < 50; i++) {
      try { await sdk.getDocFromCache(ref); break } catch { await wait() }
    }
    const loaded = await service.fetchProjectSnapshot({ uid: 'owner', projectId: ref.id })
    void service.saveProjectSnapshot({
      uid: 'owner',
      projectId: ref.id,
      name: 'Quiet 2',
      snapshot: { ...loaded.snapshot, floor: { color: '#444444' } },
      baseline: loaded.snapshot,
    }).catch(() => {})
    let stored = (await sdk.getDocFromCache(ref)).data()
    for (let i = 0; i < 100; i++) {
      stored = (await sdk.getDocFromCache(ref)).data()
      if (stored.name === 'Quiet 2') break
      await wait()
    }
    await sdk.terminate(db)
    return { available: true, id: ref.id, name: stored.name, color: stored.snapshot.floor.color }
  })
  expect(saved).toEqual({ available: true, id: 'quiet-project', name: 'Quiet 2', color: '#444444' })
})
