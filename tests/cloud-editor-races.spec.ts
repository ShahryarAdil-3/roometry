import { expect, test, type Page } from '@playwright/test'

type CloudTestWindow = Window & {
  cloudWrites: { projectId: string | null; snapshot: { floorPlan: { rooms: { notes?: string }[] } } }[]
  delayLoad: boolean
  releaseLoad: () => void
  releaseSave: () => void
}

async function mockCloudBoundary(page: Page, delayLoad = false) {
  await page.addInitScript(({ delayed }) => {
    const state = window as unknown as CloudTestWindow
    state.cloudWrites = []
    state.delayLoad = delayed
    localStorage.setItem('roometry_guest_mode', 'true')
  }, { delayed: delayLoad })
  await page.route('**/src/firebase/firebase.js*', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: 'export const auth = { currentUser: { uid: "cloud-user", email: "test@example.invalid" } }; export const db = null; export const firebaseConfigError = null;',
  }))
  await page.route('**/firebase_auth.js*', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `export function onAuthStateChanged(auth, callback) { queueMicrotask(() => callback(auth.currentUser)); return () => {}; }
      export async function signOut() {} export async function createUserWithEmailAndPassword() {}
      export async function signInWithEmailAndPassword() {}`,
  }))
  await page.route('**/src/firebase/projects.js*', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `export async function fetchProjectSnapshot({projectId}) {
      if (window.delayLoad) await new Promise(resolve => { window.releaseLoad = resolve; });
      return { id: projectId, name: 'Cloud Studio', snapshot: {
        floorPlan: { rooms: [{id:'cloud-room',name:'Cloud room',x:-4,z:-3,width:8,depth:6,height:2.8}], selectedRoomId:'cloud-room',canvas:{width:18,depth:14,pixelsPerMeter:36}}, furniture:[]
      }};
    }
    export async function saveProjectSnapshot(payload) {
      window.cloudWrites.push(JSON.parse(JSON.stringify(payload)));
      if (window.cloudWrites.length === 1) await new Promise(resolve => { window.releaseSave = resolve; });
      return payload.projectId || 'created-cloud-project';
    }`,
  }))
}

test('authenticated project load wins over an old guest preference and blocks premature saves', async ({ page }) => {
  await mockCloudBoundary(page, true)
  await page.goto('/app/cloud-project')
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
  await page.keyboard.press('Control+s')
  expect(await page.evaluate(() => (window as unknown as CloudTestWindow).cloudWrites.length)).toBe(0)
  await expect.poll(() => page.evaluate(() => typeof (window as unknown as CloudTestWindow).releaseLoad)).toBe('function')
  await page.evaluate(() => (window as unknown as CloudTestWindow).releaseLoad())
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
  await expect(page.locator('.editor-header-title h1')).toHaveText('Cloud Studio')
})

test('first cloud save retains edits made in flight and uses the same project id', async ({ page }) => {
  await mockCloudBoundary(page)
  await page.goto('/app')
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
  await page.evaluate(async () => {
    const storeUrl = performance.getEntriesByType('resource').map((entry) => entry.name).find((url) => new URL(url).pathname === '/src/store/useSceneStore.ts')!
    const { useSceneStore } = await import(storeUrl) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().createRoom({ id: 'new-room', name: 'Draft', x: -3, z: -3, width: 6, depth: 6, height: 2.8, wallThickness: 0.15 })
  })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => page.evaluate(() => typeof (window as unknown as CloudTestWindow).releaseSave)).toBe('function')
  await page.evaluate(async () => {
    const storeUrl = performance.getEntriesByType('resource').map((entry) => entry.name).find((url) => new URL(url).pathname === '/src/store/useSceneStore.ts')!
    const { useSceneStore } = await import(storeUrl) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().updateRoom('new-room', { notes: 'Edited while saving' })
    ;(window as unknown as CloudTestWindow).releaseSave()
  })
  await expect(page.locator('.editor-save-status')).toHaveText(/^Saved/)
  expect(await page.evaluate(async () => {
    const storeUrl = performance.getEntriesByType('resource').map((entry) => entry.name).find((url) => new URL(url).pathname === '/src/store/useSceneStore.ts')!
    const { useSceneStore } = await import(storeUrl) as typeof import('../src/store/useSceneStore')
    return useSceneStore.getState().floorPlan.rooms.find((room) => room.id === 'new-room')?.notes
  })).toBe('Edited while saving')
  const writes = await page.evaluate(() => (window as unknown as CloudTestWindow).cloudWrites)
  expect(writes).toHaveLength(2)
  expect(writes[1].projectId).toBe('created-cloud-project')
  expect(writes[1].snapshot.floorPlan.rooms[0].notes).toBe('Edited while saving')
  await expect(page).toHaveURL(/\/app\/created-cloud-project$/)
})
