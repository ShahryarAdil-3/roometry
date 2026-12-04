import { expect, test, type Page } from '@playwright/test'

const openNewGuestProject = async (page: Page) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  await page.getByPlaceholder('My Living Room').fill('Help Tour')
  const numericFields = page.locator('.modal-form input[type="number"]')
  await numericFields.nth(0).fill('12')
  await numericFields.nth(1).fill('10')
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
}

test('first visit explains how to start in plain language and can be dismissed for good', async ({ page }) => {
  await openNewGuestProject(page)

  const tour = page.locator('.editor-onboarding')
  await expect(tour).toBeVisible()
  await expect(tour).toContainText('Draw a room')
  await expect(tour).toContainText('Place furniture')
  await expect(tour).toContainText('Look around in 3D')

  await tour.getByRole('button', { name: 'Show me how' }).click()
  const help = page.getByRole('dialog', { name: 'Help' })
  await expect(help).toBeVisible()
  await expect(help.getByRole('tab', { name: 'Basics' })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Escape')
  await expect(help).toBeHidden()

  await tour.getByRole('button', { name: 'Dismiss getting started' }).click()
  await expect(tour).toBeHidden()

  await page.reload()
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
  await expect(page.locator('.editor-onboarding')).toHaveCount(0)
})

test('help dialog pairs plain-language basics with the shortcut reference', async ({ page }) => {
  await openNewGuestProject(page)
  await page.getByRole('button', { name: 'Dismiss getting started' }).click()

  await page.getByRole('button', { name: 'Help', exact: true }).click()
  const help = page.getByRole('dialog', { name: 'Help' })
  await expect(help).toBeVisible()

  const basicsTab = help.getByRole('tab', { name: 'Basics' })
  await expect(basicsTab).toHaveAttribute('aria-selected', 'true')
  await expect(help).toContainText(/drag on the empty grid/i)
  await expect(help).toContainText(/doors and windows/i)
  await expect(help).toContainText(/save/i)

  await help.getByRole('tab', { name: 'Keyboard shortcuts' }).click()
  await expect(help).toContainText('Save project')

  await page.keyboard.press('Escape')
  await expect(help).toBeHidden()
})

test('question mark opens the shortcut reference and Escape returns focus to Help', async ({ page }) => {
  await openNewGuestProject(page)
  await page.getByRole('button', { name: 'Dismiss getting started' }).click()

  await page.keyboard.press('?')
  const help = page.getByRole('dialog', { name: 'Help' })
  await expect(help).toBeVisible()
  await expect(help.getByRole('tab', { name: 'Keyboard shortcuts' })).toHaveAttribute('aria-selected', 'true')

  await page.keyboard.press('Escape')
  await expect(help).toBeHidden()
  await expect(page.getByRole('button', { name: 'Help', exact: true })).toBeFocused()
})

test('the sidebar starts simple and reveals detailed tools on request', async ({ page }) => {
  await openNewGuestProject(page)

  await expect(page.locator('.sidebar-mode-toggle button.active')).toHaveText('Simple')
  await expect(page.locator('details.control-section').filter({ hasText: 'Rooms' }).locator('.control-hint')).toContainText(/drag on the empty grid/i)
  await expect(page.locator('details.control-section').filter({ hasText: 'Doors' })).toHaveCount(0)
  await expect(page.locator('details.control-section').filter({ hasText: 'Windows' })).toHaveCount(0)
  await expect(page.locator('details.control-section').filter({ hasText: 'Design metrics' })).toHaveCount(0)

  await page.getByRole('button', { name: 'More tools: doors, windows, room shape' }).click()
  await expect(page.locator('details.control-section').filter({ hasText: 'Doors' })).toBeVisible()
  await expect(page.locator('details.control-section').filter({ hasText: 'Windows' })).toBeVisible()
  await expect(page.locator('details.control-section').filter({ hasText: 'Design metrics' })).toBeVisible()
  await expect(page.locator('.sidebar-mode-toggle button.active')).toHaveText('All tools')

  await page.reload()
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
  await expect(page.locator('.sidebar-mode-toggle button.active')).toHaveText('All tools')
  await expect(page.locator('details.control-section').filter({ hasText: 'Doors' })).toBeVisible()
})

test('creating a project explains each choice in plain language', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()

  const dialog = page.getByRole('dialog', { name: 'Create New Project' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText(/change these later/i)
  await expect(dialog).toContainText(/easy to see/i)
})
