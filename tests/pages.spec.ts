import { expect, test, type Page } from '@playwright/test'

const seedGuestProject = (page: Page) =>
  page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
    window.localStorage.setItem('roometry_guest_rooms', JSON.stringify([
      {
        id: 'room_seed_1',
        name: 'Seed Studio',
        createdAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-01T10:00:00.000Z',
        roomCount: 1,
        floorPlan: {
          rooms: [
            {
              id: 'seed-room',
              name: 'Seed Studio',
              x: -4,
              z: -3,
              width: 8,
              depth: 6,
              height: 2.8,
            },
          ],
          canvas: { width: 18, depth: 14 },
          selectedRoomId: 'seed-room',
        },
        snapshot: {
          floorPlan: {
            rooms: [
              { id: 'seed-room', name: 'Seed Studio', x: -4, z: -3, width: 8, depth: 6, height: 2.8 },
            ],
            canvas: { width: 18, depth: 14 },
            selectedRoomId: 'seed-room',
          },
          furniture: [],
        },
      },
    ]))
  })

test('landing preview cards link to registration', async ({ page }) => {
  await page.goto('/')
  const cards = page.locator('.preview-card-link')
  await expect(cards).toHaveCount(3)
  await cards.first().click()
  await expect(page).toHaveURL(/\/register$/)
})

test('auth pages keep a way back to the landing page on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 820 })
  await page.goto('/login')
  const homeLink = page.getByRole('link', { name: 'Back to the Roometry home page' })
  await expect(homeLink).toBeVisible()
  await homeLink.click()
  await expect(page).toHaveURL(/\/$/)
})

test('dashboard cards open, rename, and stay reachable without hover', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await seedGuestProject(page)
  await page.goto('/dashboard')

  const card = page.locator('.project-card')
  await expect(card).toHaveCount(1)
  await expect(page.locator('.project-card-title')).toHaveText('Seed Studio')

  await page.locator('.project-card-more-btn').click()
  await card.locator('.project-card-action-btn').first().click()

  const editInput = page.locator('.modal-content input[type="text"]')
  await expect(editInput).toHaveValue('Seed Studio')
  await editInput.fill('Renamed Studio')
  await page.getByRole('button', { name: 'Save Changes' }).click()
  await expect(page.locator('.project-card-title')).toHaveText('Renamed Studio')

  expect(await page.evaluate(() => {
    const projects = JSON.parse(window.localStorage.getItem('roometry_guest_rooms') ?? '[]')
    return projects[0]?.name
  })).toBe('Renamed Studio')

  await card.click()
  await expect(page).toHaveURL(/\/app\/room_seed_1$/)
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()

  expect(pageErrors).toEqual([])
})

test('dark theme applies to the dashboard', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry-theme', 'dark')
  })
  await seedGuestProject(page)
  await page.goto('/dashboard')

  await expect(page.locator('.dashboard-shell')).toHaveCSS('background-color', 'rgb(26, 31, 38)')
  await expect(page.locator('.project-card')).toHaveCSS('background-color', 'rgb(34, 40, 47)')

  await page.getByRole('button', { name: 'Switch to light theme' }).click()
  await expect(page.locator('.dashboard-shell')).toHaveCSS('background-color', 'rgb(250, 247, 244)')
})
