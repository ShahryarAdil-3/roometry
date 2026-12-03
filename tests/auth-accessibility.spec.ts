import { expect, test, type Locator } from '@playwright/test'

// WCAG 2.1 AA normal-text contrast is 4.5:1. These buttons are small text, so
// they must clear the normal-text threshold in both themes and hover states.
const contrastRatio = (element: Locator) => element.evaluate((node) => {
  const luminance = (color: string) => {
    const channels = color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map((channel) => {
      const value = channel / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
  }
  const style = getComputedStyle(node)
  const values = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => a - b)
  return (values[1] + 0.05) / (values[0] + 0.05)
})

for (const { path, label } of [
  { path: '/login', label: 'Sign in' },
  { path: '/register', label: 'Create account' },
]) {
  for (const theme of ['light', 'dark']) {
    test(`${label} keeps normal-text contrast in ${theme} theme`, async ({ page }) => {
      await page.goto(path)
      await page.evaluate((value) => document.documentElement.setAttribute('data-theme', value), theme)
      const button = page.getByRole('button', { name: label, exact: true })
      await expect(button).toBeVisible()
      expect(await contrastRatio(button)).toBeGreaterThanOrEqual(4.5)
      await button.hover()
      await expect.poll(() => contrastRatio(button)).toBeGreaterThanOrEqual(4.5)
    })
  }
}
