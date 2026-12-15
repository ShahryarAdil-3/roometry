import { expect, test, type Page } from '@playwright/test'

const seedGuestProjects = (page: Page, count = 3) =>
  page.addInitScript((total) => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
    window.localStorage.setItem('roometry_guest_rooms', JSON.stringify(
      Array.from({ length: total }, (_, index) => ({
        id: `room_seed_${index + 1}`,
        name: `Motion Studio ${index + 1}`,
        createdAt: `2026-11-0${index + 1}T10:00:00.000Z`,
        updatedAt: `2026-11-0${index + 1}T10:00:00.000Z`,
        roomCount: 1,
        floorPlan: {
          rooms: [
            {
              id: `seed-room-${index + 1}`,
              name: `Motion Studio ${index + 1}`,
              x: -4,
              z: -3,
              width: 8,
              depth: 6,
              height: 2.8,
            },
          ],
          canvas: { width: 18, depth: 14 },
          selectedRoomId: `seed-room-${index + 1}`,
        },
        snapshot: {
          floorPlan: {
            rooms: [
              { id: `seed-room-${index + 1}`, name: `Motion Studio ${index + 1}`, x: -4, z: -3, width: 8, depth: 6, height: 2.8 },
            ],
            canvas: { width: 18, depth: 14 },
            selectedRoomId: `seed-room-${index + 1}`,
          },
          furniture: [],
        },
      })),
    ))
  }, count)

test('landing hero lines animate in and scroll progress tracks the page', async ({ page }) => {
  await page.addInitScript(() => {
    const samples = { maxHeroOffset: 0, maxProgress: 0 }
    ;(window as unknown as { __motionSamples: typeof samples }).__motionSamples = samples
    const tick = () => {
      const line = document.querySelector('.hero-line')
      if (line) {
        const matrix = new DOMMatrixReadOnly(getComputedStyle(line).transform)
        samples.maxHeroOffset = Math.max(samples.maxHeroOffset, Math.abs(matrix.m42))
      }
      const progress = document.querySelector('.scroll-progress')
      if (progress) {
        const matrix = new DOMMatrixReadOnly(getComputedStyle(progress).transform)
        samples.maxProgress = Math.max(samples.maxProgress, Math.abs(matrix.a))
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })

  await page.goto('/')
  await expect(page.locator('.hero-title')).toBeVisible()
  await expect.poll(async () => page.evaluate(() => (
    window as unknown as { __motionSamples: { maxHeroOffset: number } }
  ).__motionSamples.maxHeroOffset)).toBeGreaterThan(4)

  await expect(page.locator('.scroll-progress')).toHaveCount(1)
  await expect(page.locator('.hero-line').first()).toHaveCSS('transform', 'none')
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.25))
  await expect.poll(async () => page.evaluate(() => (
    window as unknown as { __motionSamples: { maxProgress: number } }
  ).__motionSamples.maxProgress)).toBeGreaterThan(0.1)
})

test('landing story stays pinned and crossfades its sheets while scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/')
  const track = page.locator('.story-track')
  await expect(track).toHaveAttribute('data-pinned', 'true')

  const box = await track.boundingBox()
  expect(box).not.toBeNull()
  const trackTop = box!.y + await page.evaluate(() => window.scrollY)
  const span = box!.height - await page.evaluate(() => window.innerHeight)
  expect(span).toBeGreaterThan(600)

  await page.evaluate((y) => window.scrollTo(0, y), trackTop + span * 0.5)
  const pin = page.locator('.story-pin')
  await expect(pin).toHaveAttribute('data-active-step', '1')
  await expect.poll(async () => Math.round((await pin.boundingBox())?.y ?? 99)).toBe(0)
  await expect(page.locator('.story-step').nth(1)).toHaveAttribute('data-active', 'true')
  await expect.poll(async () => page.locator('.story-progress-fill').evaluate((el) => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform)
    return matrix.a
  })).toBeGreaterThan(0.3)

  const layerOpacity = (index: number) => page.locator(`.story-layer[data-step="${index}"]`).evaluate((el) => Number(getComputedStyle(el).opacity))
  await expect.poll(() => layerOpacity(1)).toBeGreaterThan(0.95)
  await expect.poll(() => layerOpacity(0)).toBeLessThan(0.05)
  await expect.poll(() => layerOpacity(2)).toBeLessThan(0.05)

  await page.evaluate((y) => window.scrollTo(0, y), trackTop + span * 0.9)
  await expect(pin).toHaveAttribute('data-active-step', '2')
  await expect(page.locator('.story-step').nth(2)).toHaveAttribute('data-active', 'true')
  await expect.poll(() => layerOpacity(2)).toBeGreaterThan(0.95)
  await expect.poll(() => layerOpacity(1)).toBeLessThan(0.05)
})

test('section rules draw with a scroll-driven view timeline', async ({ page }) => {
  await page.goto('/')
  const timeline = await page.locator('.section-rule').first().evaluate((el) => getComputedStyle(el).animationTimeline)
  expect(timeline).toContain('view')
})

test('hero sheet tilts toward the pointer and settles back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/')
  const hero = page.locator('.hero-visual')
  await expect(hero).toBeVisible()
  await expect(page.locator('.hero-line').first()).toHaveCSS('transform', 'none')

  const box = (await hero.boundingBox())!
  const deviation = () => hero.evaluate((el) => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform)
    return Math.max(Math.abs(matrix.m13), Math.abs(matrix.m23), Math.abs(matrix.m31), Math.abs(matrix.m32))
  })
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5)
  await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.2)
  await expect.poll(deviation).toBeGreaterThan(0.02)

  await page.mouse.move(4, 4)
  await expect.poll(deviation, { timeout: 4000 }).toBeLessThan(0.002)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(hero).toBeVisible()
  const stillBox = (await hero.boundingBox())!
  await page.mouse.move(stillBox.x + stillBox.width * 0.5, stillBox.y + stillBox.height * 0.5)
  await page.mouse.move(stillBox.x + stillBox.width * 0.85, stillBox.y + stillBox.height * 0.2)
  await page.waitForTimeout(150)
  await expect(hero).toHaveCSS('transform', 'none')
})

test('dashboard cards stagger in and respond to hover', async ({ page }) => {
  await page.addInitScript(() => {
    const samples = { minOpacity: 1, maxOffset: 0 }
    ;(window as unknown as { __cardSamples: typeof samples }).__cardSamples = samples
    const tick = () => {
      const card = document.querySelector('.project-card')
      if (card) {
        const style = getComputedStyle(card)
        samples.minOpacity = Math.min(samples.minOpacity, Number(style.opacity))
        const matrix = new DOMMatrixReadOnly(style.transform)
        samples.maxOffset = Math.max(samples.maxOffset, Math.abs(matrix.m42))
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await seedGuestProjects(page, 3)
  await page.goto('/dashboard')

  const cards = page.locator('.project-card')
  await expect(cards).toHaveCount(3)
  await expect(page.locator('.project-card-title').first()).toContainText('Motion Studio')

  await expect.poll(async () => page.evaluate(() => (
    window as unknown as { __cardSamples: { maxOffset: number } }
  ).__cardSamples.maxOffset)).toBeGreaterThan(4)
  await expect.poll(async () => cards.first().evaluate((el) => getComputedStyle(el).opacity)).toBe('1')

  const card = cards.first()
  await card.hover()
  await expect.poll(async () => card.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42)).toBeLessThan(-2)
})

test('dashboard dialog enters with a visible transition', async ({ page }) => {
  await seedGuestProjects(page, 1)
  await page.goto('/dashboard')
  await expect(page.locator('.project-card')).toHaveCount(1)

  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  const modal = page.getByRole('dialog', { name: 'Create New Project' })
  await expect(modal).toBeVisible()

  const observed = await page.evaluate(() => new Promise<{ minOpacity: number; maxOffset: number }>((resolve) => {
    let minOpacity = 1
    let maxOffset = 0
    const start = performance.now()
    const tick = () => {
      const el = document.querySelector('.modal-content')
      if (el) {
        const style = getComputedStyle(el)
        minOpacity = Math.min(minOpacity, Number(style.opacity))
        maxOffset = Math.max(maxOffset, Math.abs(new DOMMatrixReadOnly(style.transform).m42))
      }
      if (performance.now() - start > 250) resolve({ minOpacity, maxOffset })
      else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }))
  expect(observed.minOpacity < 1 || observed.maxOffset > 2).toBe(true)
  await expect.poll(async () => modal.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
})

test('reduced motion keeps landing and dashboard still', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  const page = await context.newPage()

  await page.goto('/')
  await expect(page.locator('.hero-title')).toBeVisible()
  await expect(page.locator('.scroll-progress')).toHaveCount(0)
  await expect(page.locator('.story-track')).toHaveAttribute('data-pinned', 'false')
  await expect(page.locator('.story-progress')).toHaveCount(0)
  await expect(page.locator('.story-layer')).toHaveCount(0)
  await expect(page.locator('.hero-line').first()).toHaveCSS('transform', 'none')
  expect(await page.evaluate(() => (
    document.querySelector('.landing-shell')?.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running').length ?? 0
  ))).toBe(0)

  await seedGuestProjects(page, 2)
  await page.goto('/dashboard')
  const card = page.locator('.project-card').first()
  await expect(card).toHaveCSS('opacity', '1')
  await card.hover()
  await expect(card).toHaveCSS('transform', 'none')
  await context.close()
})
