import { expect, test, type Locator, type Page } from '@playwright/test'

// Guidelines under test:
// - WCAG 2.1 AA contrast for every piece of visible text.
// - One h1 per page, headings never skip a level.
// - 44x44 px touch targets on public pages, 44 px for the editor's icon controls.
// - No supporting text smaller than 12 px.
// - Named primary actions and a skip link for keyboard users.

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

const openNewGuestProject = async (page: Page) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  await page.getByPlaceholder('My Living Room').fill('Guideline Studio')
  const numericFields = page.locator('.modal-form input[type="number"]')
  await numericFields.nth(0).fill('12')
  await numericFields.nth(1).fill('10')
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()
  await expect(page.getByRole('application', { name: 'Floor map drawing canvas' })).toBeVisible()
}

const AUDIT = async () => {
  // Wait for finite entrance animations so fades and scales don't skew measurements.
  const running = document.getAnimations().filter((animation) => {
    const timing = animation.effect?.getComputedTiming()
    return timing && timing.iterations !== Infinity
  })
  await Promise.race([
    Promise.all(running.map((animation) => animation.finished.catch(() => undefined))),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ])

  const visible = (el: Element) => {
    const style = getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false
    if (el.closest('[aria-hidden="true"]')) return false
    const rect = el.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  }
  const nameOf = (el: Element) =>
    (
      el.getAttribute('aria-label') ||
      el.textContent ||
      el.getAttribute('title') ||
      (el as HTMLInputElement).value ||
      ''
    )
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 60)

  const interactive = Array.from(
    document.querySelectorAll(
      'a[href],button,input,select,textarea,[role="button"],[role="tab"],[role="link"],[tabindex]:not([tabindex="-1"])',
    ),
  ).filter(visible)

  const smallTargets = interactive
    .map((el) => {
      const rect = el.getBoundingClientRect()
      return {
        tag: el.tagName.toLowerCase(),
        name: nameOf(el),
        w: Math.round(rect.width),
        h: Math.round(rect.height),
      }
    })
    .filter((item) => (item.w < 44 || item.h < 44) && !item.name.startsWith('Skip to'))
    .slice(0, 30)

  const headings = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6'))
    .filter(visible)
    .map((el) => ({ level: Number(el.tagName[1]), text: nameOf(el).slice(0, 60) }))

  const headingSkips: string[] = []
  let last = 0
  for (const heading of headings) {
    if (last && heading.level > last + 1) headingSkips.push(`${last}->${heading.level} "${heading.text}"`)
    last = heading.level
  }
  const h1Count = headings.filter((heading) => heading.level === 1).length

  const parseRgb = (value: string) => {
    const match = value.match(/rgba?\(([^)]+)\)/)
    if (!match) return null
    const parts = match[1].split(',').map((part) => Number(part.trim()))
    if (parts.length < 3) return null
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 }
  }
  const luminance = ({ r, g, b }: { r: number; g: number; b: number }) => {
    const channel = (c: number) => {
      const s = c / 255
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
  }
  const ratio = (fg: { r: number; g: number; b: number }, bg: { r: number; g: number; b: number }) => {
    const a = luminance(fg)
    const b = luminance(bg)
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  }
  const over = (
    top: { r: number; g: number; b: number; a: number },
    bottom: { r: number; g: number; b: number },
  ) => ({
    r: top.r * top.a + bottom.r * (1 - top.a),
    g: top.g * top.a + bottom.g * (1 - top.a),
    b: top.b * top.a + bottom.b * (1 - top.a),
  })
  const background = (el: Element) => {
    const layers: Array<{ r: number; g: number; b: number; a: number }> = []
    let node: Element | null = el
    while (node) {
      const style = getComputedStyle(node)
      if (style.backgroundImage !== 'none') return null
      const color = parseRgb(style.backgroundColor)
      if (color && color.a > 0) {
        layers.push(color)
        if (color.a >= 0.999) break
      }
      node = node.parentElement
    }
    let result = { r: 255, g: 255, b: 255 }
    for (let index = layers.length - 1; index >= 0; index -= 1) {
      result = over(layers[index], result)
    }
    return result
  }
  const textContrast: Array<{ ratio: number; size: number; text: string; color: string }> = []
  const smallText: Array<{ size: number; text: string }> = []
  const textNodes = Array.from(
    document.querySelectorAll('p,li,span,a,button,label,small,h1,h2,h3,h4,h5,h6,dt,dd,strong,summary'),
  )
  for (const el of textNodes.slice(0, 1200)) {
    if (!visible(el)) continue
    const ownText = Array.from(el.childNodes)
      .filter((node) => node.nodeType === 3 && node.textContent && node.textContent.trim().length > 2)
      .map((node) => node.textContent!.trim())
      .join(' ')
    if (!ownText) continue
    const style = getComputedStyle(el)
    const size = Number.parseFloat(style.fontSize)
    if (size < 12) smallText.push({ size, text: ownText.slice(0, 60) })
    const fg = parseRgb(style.color)
    if (!fg || fg.a < 0.95) continue
    const bg = background(el)
    if (!bg) continue
    const weight = Number.parseInt(style.fontWeight, 10) || 400
    const large = size >= 24 || (size >= 18.66 && weight >= 700)
    const value = ratio(fg, bg)
    if (value < (large ? 3 : 4.5)) {
      textContrast.push({ ratio: Number(value.toFixed(2)), size, text: ownText.slice(0, 60), color: style.color })
    }
  }

  return {
    url: location.pathname,
    overflowX: Math.round(document.documentElement.scrollWidth - innerWidth),
    smallTargets,
    headings,
    headingSkips,
    h1Count,
    textContrast: textContrast.slice(0, 25),
    contrastCount: textContrast.length,
    smallText: smallText.slice(0, 20),
    smallTextCount: smallText.length,
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '',
    lang: document.documentElement.lang,
  }
}

type AuditReport = Awaited<ReturnType<typeof AUDIT>>

const expectCleanPage = (report: AuditReport, label: string) => {
  expect(report.overflowX, `${label}: horizontal overflow`).toBe(0)
  expect(report.h1Count, `${label}: exactly one h1 ${JSON.stringify(report.headings)}`).toBe(1)
  expect(report.headingSkips, `${label}: heading level skips`).toEqual([])
  expect(report.smallTextCount, `${label}: text below 12px ${JSON.stringify(report.smallText)}`).toBe(0)
  expect(report.contrastCount, `${label}: contrast failures ${JSON.stringify(report.textContrast)}`).toBe(0)
}

const expectTarget = async (locator: Locator, label: string) => {
  await expect(locator, `${label} should be visible`).toBeVisible()
  // Wait for finite entrance animations so the box is measured at its resting size.
  await locator.page().evaluate(async () => {
    const running = document.getAnimations().filter((animation) => {
      const timing = animation.effect?.getComputedTiming()
      return timing && timing.iterations !== Infinity
    })
    await Promise.race([
      Promise.all(running.map((animation) => animation.finished.catch(() => undefined))),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ])
  })
  const box = await locator.boundingBox()
  expect(box, `${label} should have a box`).not.toBeNull()
  expect(Math.round(box!.width), `${label} width`).toBeGreaterThanOrEqual(44)
  expect(Math.round(box!.height), `${label} height`).toBeGreaterThanOrEqual(44)
}

test.describe('contrast and typography', () => {
  test('landing page text stays readable in light and dark themes', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(300)
    expectCleanPage(await page.evaluate(AUDIT), 'landing light')

    await page.evaluate(() => window.localStorage.setItem('roometry-theme', 'dark'))
    await page.reload()
    await page.waitForTimeout(300)
    expectCleanPage(await page.evaluate(AUDIT), 'landing dark')
  })

  test('auth forms stay readable in light and dark themes', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expectCleanPage(await page.evaluate(AUDIT), 'login light')

    await page.evaluate(() => window.localStorage.setItem('roometry-theme', 'dark'))
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expectCleanPage(await page.evaluate(AUDIT), 'login dark')

    await page.goto('/register')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expectCleanPage(await page.evaluate(AUDIT), 'register dark')
  })

  test('dashboard and project cards stay readable', async ({ page }) => {
    await seedGuestProject(page)
    await page.goto('/dashboard')
    await page.waitForTimeout(300)
    expectCleanPage(await page.evaluate(AUDIT), 'dashboard light')

    await page.evaluate(() => window.localStorage.setItem('roometry-theme', 'dark'))
    await page.reload()
    await page.waitForTimeout(300)
    expectCleanPage(await page.evaluate(AUDIT), 'dashboard dark')
  })

  test('the editor and its help dialog stay readable', async ({ page }) => {
    await openNewGuestProject(page)
    expectCleanPage(await page.evaluate(AUDIT), 'editor')
    await page.getByRole('button', { name: 'Help', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Help' })).toBeVisible()
    expectCleanPage(await page.evaluate(AUDIT), 'help dialog')
  })
})

test.describe('structure', () => {
  test('public pages keep one h1 and an ordered outline', async ({ page }) => {
    for (const path of ['/', '/login', '/register']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const report = await page.evaluate(AUDIT)
      expect(report.h1Count, `${path}: exactly one h1 ${JSON.stringify(report.headings)}`).toBe(1)
      expect(report.headingSkips, `${path}: heading skips`).toEqual([])
    }
  })

  test('dashboard and editor keep one h1 and an ordered outline', async ({ page }) => {
    await seedGuestProject(page)
    await page.goto('/dashboard')
    await page.waitForTimeout(300)
    let report = await page.evaluate(AUDIT)
    expect(report.h1Count, `dashboard: exactly one h1 ${JSON.stringify(report.headings)}`).toBe(1)
    expect(report.headingSkips, 'dashboard: heading skips').toEqual([])

    await openNewGuestProject(page)
    report = await page.evaluate(AUDIT)
    expect(report.h1Count, `editor: exactly one h1 ${JSON.stringify(report.headings)}`).toBe(1)
    expect(report.headingSkips, 'editor: heading skips').toEqual([])
  })

  test('the document has a descriptive title and description', async ({ page }) => {
    await page.goto('/')
    const report = await page.evaluate(AUDIT)
    expect(report.title).toMatch(/Roometry/i)
    expect(report.description.length).toBeGreaterThan(40)
    expect(report.lang).toBe('en')
  })
})

test.describe('touch targets', () => {
  test('landing navigation and footer are comfortable to tap', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')

    for (const selector of [
      '.landing-logo',
      '.landing-nav-link',
      '.landing-nav-button',
      '.theme-toggle',
      '.landing-footer-logo',
      '.landing-footer-link',
    ]) {
      const targets = page.locator(`${selector}:visible`)
      expect(await targets.count(), `landing ${selector} should have visible targets`).toBeGreaterThan(0)
      for (const target of await targets.all()) {
        await expectTarget(target, `landing ${selector}`)
      }
    }
  })

  test('auth controls are comfortable to tap', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/login')

    for (const selector of [
      '.auth-mobile-home',
      '.auth-password-toggle',
      '.auth-card-form button[type="submit"]',
      '.auth-guest-button',
    ]) {
      await expectTarget(page.locator(selector).first(), `login ${selector}`)
    }
  })

  test('dashboard controls and dialog controls are comfortable to tap', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('roometry_guest_mode', 'true'))
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/dashboard')

    for (const selector of [
      '.theme-toggle',
      '.dashboard-button-primary',
      '.dashboard-button-secondary',
      '.quick-action',
    ]) {
      await expectTarget(page.locator(selector).first(), `dashboard ${selector}`)
    }

    await page.locator('.dashboard-button-primary').click()
    await expectTarget(page.getByRole('button', { name: 'Close create project' }), 'create dialog close')
    await expectTarget(page.locator('.modal-range').first(), 'size slider')
  })

  test('editor icon controls are comfortable to click', async ({ page }) => {
    await openNewGuestProject(page)

    for (const selector of [
      '.editor-help-btn',
      '.editor-side-panel-toggle',
      '.editor-onboarding-close',
      '.canvas-tool-btn',
      '.floor-map-view-tools button',
    ]) {
      await expectTarget(page.locator(selector).first(), `editor ${selector}`)
    }

    await page.getByRole('button', { name: 'Help', exact: true }).click()
    const tabs = page.getByRole('dialog', { name: 'Help' }).getByRole('tab')
    const count = await tabs.count()
    expect(count, 'help dialog should have tabs').toBeGreaterThan(0)
    for (let index = 0; index < count; index += 1) {
      await expectTarget(tabs.nth(index), `help tab ${index}`)
    }
  })
})

test.describe('copy', () => {
  test('the dashboard has one create action and plain guest wording', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('roometry_guest_mode', 'true'))
    await page.goto('/dashboard')

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Guest workspace')
    await expect(page.getByRole('button', { name: 'New Project', exact: true })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Exit guest mode' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Exit', exact: true })).toHaveCount(0)
  })

  test('a skip link moves keyboard users past the navigation', async ({ page }) => {
    await page.goto('/')
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Skip to main content' })
    await expect(skip).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#main-content$/)
    await expect(page.locator('#main-content')).toBeFocused()
  })
})

test.describe('keyboard and motion', () => {
  test('furniture can be placed and rotated with the keyboard in 3D', async ({ page }) => {
    test.setTimeout(90_000)
    await openNewGuestProject(page)

    await page.getByRole('button', { name: '3D Visualize', exact: true }).click()
    const stage = page.locator('.editor-canvas-stage')
    await expect(stage).toHaveAttribute('data-renderer-ready', 'true', { timeout: 30_000 })

    await page.locator('summary', { hasText: 'Furniture' }).click()
    await page.getByRole('button', { name: 'Place chair' }).click()

    const readPlacement = () =>
      page.evaluate(async () => {
        const storeUrl = performance.getEntriesByType('resource').map((entry) => entry.name)
          .find((url) => new URL(url).pathname === '/src/store/useSceneStore.ts')!
        const { useSceneStore } = (await import(storeUrl)) as typeof import('../src/store/useSceneStore')
        const state = useSceneStore.getState()
        const item = state.furniture[0]
        return {
          count: state.furniture.length,
          rotationY: state.furniturePlacement?.rotationY ?? null,
          placedRotation: item?.rotation?.[1] ?? null,
          placedPosition: item?.position ?? null,
        }
      })

    await page.keyboard.press('e')
    await page.keyboard.press('e')
    let state = await readPlacement()
    expect(state.rotationY).toBeCloseTo(0.4, 5)

    // Focus is still on the template chip; Enter places at the room centre
    // without needing a mouse.
    await page.keyboard.press('Enter')
    state = await readPlacement()
    expect(state.count).toBe(1)
    expect(state.placedRotation).toBeCloseTo(0.4, 5)
    expect(state.placedPosition?.[0]).toBeCloseTo(0, 5)
    expect(state.placedPosition?.[2]).toBeCloseTo(0, 5)

    await page.keyboard.press('q')
    state = await readPlacement()
    expect(state.rotationY).toBeCloseTo(0.2, 5)
  })

  test('a clear focus ring stays visible on dark surfaces', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('roometry_guest_mode', 'true')
      window.localStorage.setItem('roometry-theme', 'dark')
    })
    await page.goto('/dashboard')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.keyboard.press('Tab')

    const ring = await page.evaluate(() => {
      const el = document.activeElement
      const style = getComputedStyle(el!)
      return {
        color: style.outlineColor,
        width: Number.parseFloat(style.outlineWidth),
        style: style.outlineStyle,
      }
    })
    expect(ring.style).not.toBe('none')
    expect(ring.width).toBeGreaterThanOrEqual(2)
    // The lighter dark-theme focus ring (#9fc3d2) instead of the slate light-theme ring.
    expect(ring.color).toBe('rgb(159, 195, 210)')
  })

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('editor panels skip entrance animation', async ({ page }) => {
      await openNewGuestProject(page)

      await expect(page.locator('.editor-shell')).toHaveAttribute('data-reduced-motion', 'true')
      const durations = await page.locator('.editor-side-panel-content').evaluate((el) =>
        getComputedStyle(el).transitionDuration.split(',').map((value) => Number.parseFloat(value)),
      )
      for (const duration of durations) {
        expect(duration).toBeLessThanOrEqual(0.02)
      }
    })
  })
})
