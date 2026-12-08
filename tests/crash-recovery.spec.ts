import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const draftTest = (context: BrowserContext) =>
  context.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })

const readDraft = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('roometry-recovery', 1)
        request.onupgradeneeded = () => {
          request.result.createObjectStore('drafts')
        }
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          if (!db.objectStoreNames.contains('drafts')) {
            db.close()
            resolve(null)
            return
          }
          const get = db.transaction('drafts', 'readonly').objectStore('drafts').get('current')
          get.onsuccess = () => {
            db.close()
            resolve(get.result ?? null)
          }
          get.onerror = () => reject(get.error)
        }
      }),
  )

const createProject = async (page: Page) => {
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  await page.getByPlaceholder('My Living Room').fill('Crash Recovery Studio')
  const numericFields = page.locator('.modal-form input[type="number"]')
  await numericFields.nth(0).fill('12')
  await numericFields.nth(1).fill('10')
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()
  await expect(page).toHaveURL(/\/app\/room_/)
  return page.url()
}

const storedWidth = (page: Page) =>
  page.evaluate(() => {
    const projects = JSON.parse(window.localStorage.getItem('roometry_guest_rooms') ?? '[]')
    return projects[0]?.floorPlan?.rooms?.[0]?.width ?? null
  })

test('a closed tab keeps unsaved edits and offers to restore them', async ({ context }) => {
  await draftTest(context)
  const first = await context.newPage()
  const projectUrl = await createProject(first)

  const widthInput = first.locator('label').filter({ hasText: /^Width \(m\)/ }).locator('input')
  await widthInput.fill('7')
  await widthInput.blur()
  await expect(first.locator('.editor-save-status')).toHaveText('Unsaved changes')

  // Wait for the recovery copy, but close before the 1.5s autosave lands.
  await expect.poll(async () => Boolean((await readDraft(first)) as unknown), { timeout: 5_000 }).toBe(true)
  await first.close()

  const second = await context.newPage()
  await second.goto(projectUrl)
  const dialog = second.getByRole('dialog', { name: 'Restore unsaved work?' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Restore my work' }).click()
  await expect(dialog).toBeHidden()

  const restoredWidth = second.locator('label').filter({ hasText: /^Width \(m\)/ }).locator('input')
  await expect(restoredWidth).toHaveValue('7')
  await expect.poll(() => storedWidth(second), { timeout: 10_000 }).toBe(7)
})

test('discarding the recovery copy keeps the last saved version', async ({ context }) => {
  await draftTest(context)
  const first = await context.newPage()
  const projectUrl = await createProject(first)

  const widthInput = first.locator('label').filter({ hasText: /^Width \(m\)/ }).locator('input')
  await widthInput.fill('9')
  await widthInput.blur()
  await expect(first.locator('.editor-save-status')).toHaveText('Unsaved changes')
  await expect.poll(async () => Boolean((await readDraft(first)) as unknown), { timeout: 5_000 }).toBe(true)
  await first.close()

  const second = await context.newPage()
  await second.goto(projectUrl)
  const dialog = second.getByRole('dialog', { name: 'Restore unsaved work?' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Discard' }).click()
  await expect(dialog).toBeHidden()

  const width = second.locator('label').filter({ hasText: /^Width \(m\)/ }).locator('input')
  await expect(width).toHaveValue('12')
  expect(await readDraft(second)).toBeNull()

  await second.reload()
  await expect(second.getByRole('dialog', { name: 'Restore unsaved work?' })).toHaveCount(0)
  await expect(width).toHaveValue('12')
})
