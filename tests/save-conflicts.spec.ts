import { expect, test, type Page } from '@playwright/test'

type ConflictWindow = Window & {
  cloudSaves: { projectId?: string | null; name: string; baseline?: unknown }[]
  conflictArmed: boolean
  savedProjects: Record<string, unknown>
}

// Signed-in cloud editor whose first save reports that another tab saved first.
async function mockConflictCloud(page: Page) {
  await page.addInitScript(() => {
    const state = window as unknown as ConflictWindow
    state.cloudSaves = []
    state.conflictArmed = true
    state.savedProjects = {}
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
    body: `const original = { id: 'shared-project', name: 'Shared Studio', snapshot: {
        floorPlan: { rooms: [{ id: 'shared-room', name: 'Shared room', x: -6, z: -3, width: 12, depth: 6, height: 2.8 }], selectedRoomId: 'shared-room', canvas: { width: 20, depth: 16, pixelsPerMeter: 36 } },
        furniture: [],
      }};
      const otherCopy = { id: 'shared-project', name: 'Other tab copy', snapshot: {
        floorPlan: { rooms: [{ id: 'shared-room', name: 'Other room', x: -6, z: -3, width: 11, depth: 6, height: 2.8 }], selectedRoomId: 'shared-room', canvas: { width: 20, depth: 16, pixelsPerMeter: 36 } },
        furniture: [],
      }};
      export async function fetchProjectSnapshot({ projectId }) {
        return window.savedProjects[projectId] || original;
      }
      export async function saveProjectSnapshot(payload) {
        window.cloudSaves.push(JSON.parse(JSON.stringify(payload)));
        if (window.conflictArmed && payload.baseline) {
          window.conflictArmed = false;
          const error = new Error('This project was changed in another tab or on another device since you opened it.');
          error.code = 'project-conflict';
          error.other = { name: otherCopy.name, snapshot: otherCopy.snapshot };
          throw error;
        }
        const id = payload.projectId || 'copy-project-id';
        window.savedProjects[id] = { id, name: payload.name, snapshot: payload.snapshot };
        return id;
      }`,
  }))
}

const widthInput = (page: Page) =>
  page.locator('label').filter({ hasText: /^Width \(m\)/ }).locator('input')

test('a conflict offers to keep my version instead of overwriting silently', async ({ page }) => {
  await mockConflictCloud(page)
  await page.goto('/app/shared-project')
  await expect(page.locator('.editor-header-title h1')).toHaveText('Shared Studio')

  await widthInput(page).fill('5')
  await widthInput(page).blur()
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  const dialog = page.getByRole('dialog', { name: 'This project changed elsewhere' })
  await expect(dialog).toBeVisible()
  await expect(page.locator('.editor-save-status')).toHaveText('Changed in another tab')

  await dialog.getByRole('button', { name: 'Keep mine' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('.editor-save-status')).toHaveText(/^Saved/)

  const saves = await page.evaluate(() => (window as unknown as ConflictWindow).cloudSaves)
  expect(saves).toHaveLength(2)
  expect(saves[0].baseline).toBeTruthy()
  expect(saves[1].baseline ?? null).toBeNull()
  expect(saves[1].projectId).toBe('shared-project')
  expect(saves[1].name).toBe('Shared Studio')
  expect((saves[1] as unknown as { snapshot: { floorPlan: { rooms: { width: number }[] } } }).snapshot.floorPlan.rooms[0].width).toBe(5)
  await expect(widthInput(page)).toHaveValue('5')
})

test('using the other copy replaces my edits with what was saved last', async ({ page }) => {
  await mockConflictCloud(page)
  await page.goto('/app/shared-project')
  await expect(page.locator('.editor-header-title h1')).toHaveText('Shared Studio')

  await widthInput(page).fill('5')
  await widthInput(page).blur()
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  const dialog = page.getByRole('dialog', { name: 'This project changed elsewhere' })
  await dialog.getByRole('button', { name: 'Use the other copy' }).click()
  await expect(dialog).toBeHidden()

  await expect(page.locator('.editor-header-title h1')).toHaveText('Other tab copy')
  await expect(widthInput(page)).toHaveValue('11')
  await expect(page.locator('.editor-save-status')).toHaveText(/^Saved/)
  expect(await page.evaluate(() => (window as unknown as ConflictWindow).cloudSaves)).toHaveLength(1)
})

test('saving as a copy keeps both versions', async ({ page }) => {
  await mockConflictCloud(page)
  await page.goto('/app/shared-project')
  await expect(page.locator('.editor-header-title h1')).toHaveText('Shared Studio')

  await widthInput(page).fill('5')
  await widthInput(page).blur()
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  const dialog = page.getByRole('dialog', { name: 'This project changed elsewhere' })
  await dialog.getByRole('button', { name: 'Save as a copy' }).click()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/\/app\/copy-project-id$/)
  await expect(page.locator('.editor-header-title h1')).toHaveText('Shared Studio (copy)')
  await expect(widthInput(page)).toHaveValue('5')
  await expect(page.locator('.editor-save-status')).toHaveText(/^Saved/)

  const saves = await page.evaluate(() => (window as unknown as ConflictWindow).cloudSaves)
  expect(saves).toHaveLength(2)
  expect(saves[1].projectId ?? null).toBeNull()
  expect(saves[1].name).toBe('Shared Studio (copy)')
})
