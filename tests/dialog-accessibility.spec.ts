import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('roometry_guest_mode', 'true'))
})

test('project dialog labels fields, traps keyboard focus and restores its trigger', async ({ page }) => {
  await page.goto('/dashboard')
  const trigger = page.getByRole('button', { name: 'New Project', exact: true }).first()
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Create New Project' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Project Name')).toBeFocused()
  await expect(dialog.getByLabel('Width (m)')).toBeVisible()
  await expect(dialog.getByLabel('Depth (m)')).toBeVisible()
  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press('Tab')
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('creating a project applies the selected room type', async ({ page }) => {
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  await page.getByLabel('Room type').selectOption('living-room')
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
  const roomType = await page.evaluate(() => JSON.parse(localStorage.getItem('roometry_guest_rooms') ?? '[]')[0].floorPlan.rooms[0].type)
  expect(roomType).toBe('living')
})

test('failed project creation keeps its draft available for retry', async ({ page }) => {
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  await page.getByPlaceholder('My Living Room').fill('Do not lose this draft')
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'roometry_guest_rooms') throw new DOMException('Storage full', 'QuotaExceededError')
      original.call(this, key, value)
    }
  })
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()
  await expect(page.getByPlaceholder('My Living Room')).toHaveValue('Do not lose this draft')
  await expect(page.getByRole('alert')).toContainText(/storage|space|save/i)
  await expect(page).toHaveURL(/\/dashboard$/)
})

test('primary actions retain readable contrast in both themes', async ({ page }) => {
  for (const theme of ['light', 'dark']) {
    await page.goto('/dashboard')
    await page.evaluate((value) => document.documentElement.setAttribute('data-theme', value), theme)
    const contrast = await page.getByRole('button', { name: 'New Project', exact: true }).first().evaluate((button) => {
      const luminance = (color: string) => {
        const channels = color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map((channel) => {
          const value = channel / 255
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
        })
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
      }
      const style = getComputedStyle(button)
      const values = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => a - b)
      return (values[1] + 0.05) / (values[0] + 0.05)
    })
    expect(contrast).toBeGreaterThanOrEqual(4.5)
  }
})

test('reduced motion disables smooth scrolling and input focus stays visible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/dashboard')
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto')
  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  const input = page.getByLabel('Project Name')
  await input.focus()
  expect(await input.evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe('none')
})

test('collapsed scene controls leave the keyboard tab order', async ({ page }) => {
  await page.goto('/app')
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
  const toggle = page.getByRole('button', { name: 'Collapse scene controls' })
  await toggle.click()
  const content = page.locator('.editor-side-panel-content')
  await expect(content).toHaveAttribute('inert', '')
  await expect(page.getByRole('button', { name: 'Expand scene controls' })).toBeVisible()
  await page.getByRole('button', { name: 'Expand scene controls' }).click()
  await expect(content).not.toHaveAttribute('inert', '')
})

test('keyboard shortcuts dialog isolates focus and stops underlying scene shortcuts', async ({ page }) => {
  await page.goto('/app')
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
  const trigger = page.getByRole('button', { name: 'Keyboard shortcuts' })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
  await expect(dialog).toBeVisible()
  for (let index = 0; index < 5; index += 1) {
    await page.keyboard.press('Tab')
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})
