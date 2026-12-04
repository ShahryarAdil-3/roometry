import { expect, test } from '@playwright/test'

test('landing describes available tools without unsupported promises or endorsements', async ({ page }) => {
  await page.goto('/')
  const landing = page.locator('.landing-shell')

  await expect(landing).not.toContainText(/collaborat|hundreds|version control|videos|loved by designers|what our users say/i)
  await expect(landing).toContainText(/six built-in furniture types/i)
  await expect(landing).toContainText(/bundled sample/i)
  await expect(landing).toContainText(/GLB uploads/i)
  await expect(landing).toContainText(/guest projects.*this browser/i)
  await expect(landing).toContainText(/sign in.*cloud/i)
  await expect(landing).toContainText(/undo.*redo.*session/i)
  await expect(landing).toContainText(/2D plans.*SVG.*PNG/i)
  await expect(landing.locator('blockquote')).toHaveCount(0)
})

test('hero presents an accessible, explicitly illustrative architectural plan', async ({ page }) => {
  await page.goto('/')
  const plan = page.getByRole('img', { name: /illustrative.*floor plan/i })

  await expect(plan).toBeVisible()
  await expect(plan).toHaveAccessibleDescription(/living.*4.*6.*bedroom.*4.*3.*kitchen.*4.*3/i)
  await expect(plan.locator('text')).toContainText(['8.0 m', '6.0 m', 'Living / dining', '4.0 × 6.0 m', 'Bedroom', '4.0 × 3.0 m', 'Kitchen', '4.0 × 3.0 m'])
  await expect(page.locator('.hero-visual figcaption')).toContainText(/illustration.*not an app screenshot/i)
  await expect(plan.locator('path, rect, line')).not.toHaveCount(0)
})

test('existing landing entry points still reach registration and guest projects', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Start Designing', exact: true }).click()
  await expect(page).toHaveURL(/\/register$/)

  await page.goto('/')
  await expect(page.getByRole('link', { name: 'My Projects', exact: true })).toHaveAttribute('href', '/dashboard')
  await page.getByRole('button', { name: 'Try Demo', exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.locator('.dashboard-shell')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('roometry_guest_mode'))).toBe('true')

  await page.goto('/')
  await page.getByRole('link', { name: 'My Projects', exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
})

test('sections reveal on scroll and cards respond to hover', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('.feature-card').first()

  // Below the fold, so the entrance has not run yet.
  await expect.poll(async () => Number(await card.evaluate((element) => getComputedStyle(element).opacity))).toBe(0)

  await card.scrollIntoViewIfNeeded()
  await expect.poll(
    async () => Number(await card.evaluate((element) => getComputedStyle(element).opacity)),
    { timeout: 4000 },
  ).toBe(1)

  await card.hover()
  await expect.poll(async () => card.evaluate((element) => getComputedStyle(element).transform)).not.toBe('none')
})

for (const theme of ['light', 'dark']) {
  test(`primary landing actions meet normal-text contrast in ${theme} theme`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('roometry-theme', value), theme)
    await page.goto('/')
    const buttons = page.locator('.landing-nav-button, .hero-button-primary, .final-cta-button-primary')
    await expect(buttons).toHaveCount(3)

    for (const button of await buttons.all()) {
      await button.scrollIntoViewIfNeeded()
      for (const hover of [false, true]) {
        if (hover) await button.hover()
        // Poll through any finite color transition; test the actual rendered colors.
        await expect.poll(() => button.evaluate((element) => {
          const style = getComputedStyle(element)
          const luminance = (color: string) => {
            const channels = color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map((channel) => {
              const value = channel / 255
              return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
            })
            return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
          }
          const foreground = luminance(style.color)
          const background = luminance(style.backgroundColor)
          return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
        })).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
}

for (const width of [320, 390, 768, 1440]) {
  test(`reduced-motion landing remains still and unclipped at ${width}px`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.locator('.particle')).toHaveCount(0)
    const plan = page.getByRole('img', { name: /illustrative.*floor plan/i })
    await expect(plan).toBeVisible()

    const layout = await page.evaluate(() => {
      const viewport = document.documentElement.clientWidth
      const clipped = Array.from(document.querySelectorAll('.landing-shell a, .landing-shell button, .preview-card, .feature-card, .workflow-step, .hero-visual')).filter((element) => {
        const bounds = element.getBoundingClientRect()
        return bounds.width > 0 && (bounds.left < -1 || bounds.right > viewport + 1)
      }).map((element) => element.className)
      return { clipped, overflow: document.documentElement.scrollWidth > viewport }
    })
    expect(layout).toEqual({ clipped: [], overflow: false })
    expect(await plan.evaluate((element) => {
      const svg = element as unknown as SVGSVGElement
      const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width
      return Math.min(...Array.from(svg.querySelectorAll('text')).map((text) => parseFloat(getComputedStyle(text).fontSize) * scale))
    })).toBeGreaterThanOrEqual(11)

    await page.locator('.feature-card').first().scrollIntoViewIfNeeded()
    await page.locator('.feature-card').first().hover()
    await expect(page.locator('.feature-card').first()).toHaveCSS('transform', 'none')
    expect(await page.locator('.landing-shell').evaluate((element) =>
      element.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running').length,
    )).toBe(0)
  })
}
