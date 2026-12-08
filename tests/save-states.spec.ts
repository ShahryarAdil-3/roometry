import { expect, test, type Page } from '@playwright/test'

type SaveStateWindow = Window & {
  cloudWrites: { projectId: string | null }[]
  failSaves: boolean
}

async function mockCloud(page: Page) {
  await page.addInitScript(() => {
    const state = window as unknown as SaveStateWindow
    state.cloudWrites = []
    state.failSaves = false
    localStorage.setItem('roometry_guest_mode', 'true')
  })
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
      return { id: projectId, name: 'Sync Studio', snapshot: {
        floorPlan: { rooms: [{id:'cloud-room',name:'Cloud room',x:-4,z:-3,width:8,depth:6,height:2.8}], selectedRoomId:'cloud-room',canvas:{width:18,depth:14,pixelsPerMeter:36}}, furniture:[]
      }};
    }
    export async function saveProjectSnapshot(payload) {
      if (window.failSaves) throw new Error('Network unavailable. Your edits are still open; try Save again.');
      window.cloudWrites.push(JSON.parse(JSON.stringify(payload)));
      return payload.projectId || 'created-cloud-project';
    }`,
  }))
}

const setConnection = (page: Page, online: boolean) =>
  page.evaluate((online) => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online })
    window.dispatchEvent(new Event(online ? 'online' : 'offline'))
  }, online)

const addDraftRoom = (page: Page) =>
  page.evaluate(async () => {
    const storeUrl = performance.getEntriesByType('resource').map((entry) => entry.name)
      .find((url) => new URL(url).pathname === '/src/store/useSceneStore.ts')!
    const { useSceneStore } = (await import(storeUrl)) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().createRoom({ id: 'status-room', name: 'Draft', x: -3, z: -3, width: 6, depth: 6, height: 2.8, wallThickness: 0.15 })
  })

test('the saved badge counts from the last save in plain language', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/app')
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()

  const labels = await page.evaluate(async () => {
    const moduleUrl = performance.getEntriesByType('resource').map((entry) => entry.name)
      .find((url) => new URL(url).pathname === '/src/utils/saveStatus.js')!
    const { formatSavedAgo } = await import(moduleUrl) as { formatSavedAgo: (savedAt: number | null, now: number) => string }
    const now = Date.parse('2026-12-07T14:32:00.000Z')
    return [
      formatSavedAgo(null, now),
      formatSavedAgo(now - 5_000, now),
      formatSavedAgo(now - 65_000, now),
      formatSavedAgo(now - 5 * 60_000, now),
      formatSavedAgo(now - 2 * 60 * 60_000, now),
    ]
  })
  expect(labels).toEqual([
    'Saved',
    'Saved just now',
    'Saved 1 min ago',
    'Saved 5 min ago',
    'Saved at ' + new Date(Date.parse('2026-12-07T12:32:00.000Z')).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  ])

  await addDraftRoom(page)
  await expect(page.locator('.editor-save-status')).toHaveText('Saved just now', { timeout: 10_000 })
})

test('offline cloud edits are kept and saved automatically when the connection returns', async ({ page }) => {
  await mockCloud(page)
  await page.goto('/app')
  const saveButton = page.getByRole('button', { name: 'Save', exact: true })
  await expect(saveButton).toBeEnabled()

  await setConnection(page, false)
  await addDraftRoom(page)
  await expect(page.locator('.editor-save-status')).toHaveText(/Offline/)
  await page.waitForTimeout(2_500)
  expect(await page.evaluate(() => (window as unknown as SaveStateWindow).cloudWrites.length)).toBe(0)

  await setConnection(page, true)
  await expect(page.locator('.editor-save-status')).toHaveText('Saved just now', { timeout: 10_000 })
  expect(await page.evaluate(() => (window as unknown as SaveStateWindow).cloudWrites.length)).toBe(1)
  await expect(page).toHaveURL(/\/app\/created-cloud-project$/)
})

test('a failed save explains itself and a retry button finishes the save', async ({ page }) => {
  await mockCloud(page)
  await page.goto('/app')
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled()
  await page.evaluate(() => {
    ;(window as unknown as SaveStateWindow).failSaves = true
  })

  await addDraftRoom(page)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.editor-save-status')).toHaveText('Save failed')
  await expect(page.getByText('Network unavailable. Your edits are still open; try Save again.')).toBeVisible()

  await page.evaluate(() => {
    ;(window as unknown as SaveStateWindow).failSaves = false
  })
  await page.getByRole('button', { name: 'Retry save' }).click()
  await expect(page.locator('.editor-save-status')).toHaveText('Saved just now', { timeout: 10_000 })
  expect(await page.evaluate(() => (window as unknown as SaveStateWindow).cloudWrites.length)).toBe(1)
})
