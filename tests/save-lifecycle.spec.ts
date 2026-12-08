import { expect, test, type Page } from '@playwright/test'

// v0.9.0 — Solid Ground: an untitled editor must protect itself.
// Opening /app (the signed-in entry point) starts with no project record.
// Autosave is expected to create the record on the first real change, and to
// stay quiet when nothing changed.

const addDraftRoom = (page: Page) =>
  page.evaluate(async () => {
    const storeUrl = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .find((url) => new URL(url).pathname === '/src/store/useSceneStore.ts')!
    const { useSceneStore } = (await import(storeUrl)) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().createRoom({
      id: 'autosave-room',
      name: 'Draft',
      x: -3,
      z: -3,
      width: 6,
      depth: 6,
      height: 2.8,
      wallThickness: 0.15,
    })
  })

const readGuestProjects = (page: Page) =>
  page.evaluate(() => JSON.parse(window.localStorage.getItem('roometry_guest_rooms') ?? '[]'))

test('an untitled guest project autosaves on the first change and adopts an id', async ({ page }) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/app')
  const floorMap = page.getByRole('application', { name: 'Floor map drawing canvas' })
  await expect(floorMap).toBeVisible()
  await expect(page.locator('.editor-header-title h1')).toHaveText('Untitled Project')
  await expect(page).toHaveURL(/\/app$/)

  await addDraftRoom(page)
  await expect(page).toHaveURL(/\/app\/room_/u, { timeout: 10_000 })
  await expect(page.locator('.editor-save-status')).toHaveText(/^Saved/)
  await expect(page.locator('.plan-room-fill')).toHaveCount(1)

  const projects = await readGuestProjects(page)
  expect(projects).toHaveLength(1)
  expect(projects[0].id).toMatch(/^room_/)
  expect(projects[0].floorPlan.rooms[0].id).toBe('autosave-room')

  await page.reload()
  await expect(floorMap).toBeVisible()
  await expect(page.locator('.plan-room-fill')).toHaveCount(1)
  await expect(page.locator('.editor-save-status')).toHaveText(/^Saved/)
})

test('opening an empty editor creates nothing until something changes', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/app')
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()

  await page.waitForTimeout(2500)
  expect(await readGuestProjects(page)).toHaveLength(0)
  await expect(page).toHaveURL(/\/app$/)
})

test('an untitled signed-in project autosaves through the cloud layer', async ({ page }) => {
  test.setTimeout(60_000)
  type CloudWindow = Window & {
    cloudWrites: { projectId: string | null; name: string; snapshot: { floorPlan: { rooms: { id: string }[] } } }[]
  }
  await page.addInitScript(() => {
    const state = window as unknown as CloudWindow
    state.cloudWrites = []
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.route('**/src/firebase/firebase.js*', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: 'export const auth = { currentUser: { uid: "cloud-user", email: "test@example.invalid" } }; export const db = null; export const firebaseConfigError = null;',
    }),
  )
  await page.route('**/firebase_auth.js*', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `export function onAuthStateChanged(auth, callback) { queueMicrotask(() => callback(auth.currentUser)); return () => {}; }
        export async function signOut() {} export async function createUserWithEmailAndPassword() {}
        export async function signInWithEmailAndPassword() {}`,
    }),
  )
  await page.route('**/src/firebase/projects.js*', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `export async function fetchProjectSnapshot() { return null; }
        export async function saveProjectSnapshot(payload) {
          window.cloudWrites.push(JSON.parse(JSON.stringify(payload)));
          return payload.projectId || 'created-cloud-project';
        }`,
    }),
  )

  await page.goto('/app')
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
  await addDraftRoom(page)

  await expect(page).toHaveURL(/\/app\/created-cloud-project$/u, { timeout: 10_000 })
  await expect(page.locator('.editor-save-status')).toHaveText(/^Saved/)
  const writes = await page.evaluate(() => (window as unknown as CloudWindow).cloudWrites)
  expect(writes).toHaveLength(1)
  expect(writes[0].projectId).toBeNull()
  expect(writes[0].snapshot.floorPlan.rooms[0].id).toBe('autosave-room')
})
