// Captures the landing rebuild and the motion system: light and dark landing
// captures, the hero mid-entrance, the pinned story at its second and third
// sheets, dashboard cards mid-stagger, a dialog entering, and the
// reduced-motion landing for comparison.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = 'D:/UNI/Final Year Project/roometry/screenshots/motion'
await mkdir(OUT, { recursive: true })

const projects = Array.from({ length: 6 }, (_, index) => ({
  id: `room_motion_${index + 1}`,
  name: `Studio ${index + 1}`,
  createdAt: `2026-11-0${index + 1}T10:00:00.000Z`,
  updatedAt: `2026-11-0${index + 1}T10:00:00.000Z`,
  roomCount: 1,
  floorPlan: {
    rooms: [{ id: `r${index + 1}`, name: `Studio ${index + 1}`, x: -4, z: -3, width: 8, depth: 6, height: 2.8 }],
    canvas: { width: 18, depth: 14 },
    selectedRoomId: `r${index + 1}`,
  },
  snapshot: {
    floorPlan: {
      rooms: [{ id: `r${index + 1}`, name: `Studio ${index + 1}`, x: -4, z: -3, width: 8, depth: 6, height: 2.8 }],
      canvas: { width: 18, depth: 14 },
      selectedRoomId: `r${index + 1}`,
    },
    furniture: [],
  },
}))

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--force-color-profile=srgb'] })
const errors = []

const newPage = async ({ reducedMotion = 'no-preference', seed = false, theme = 'light', viewport = { width: 1440, height: 1000 } } = {}) => {
  const context = await browser.newContext({ viewport, reducedMotion, deviceScaleFactor: 1 })
  await context.addInitScript(({ seed, projects, theme }) => {
    localStorage.setItem('roometry-theme', theme)
    if (seed) {
      localStorage.setItem('roometry_guest_mode', 'true')
      localStorage.setItem('roometry_guest_rooms', JSON.stringify(projects))
    }
  }, { seed, projects, theme })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
  return { context, page }
}

const settle = async (page) => {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(900)
}

const scrollToStory = async (page, fraction) => {
  const track = await page.locator('.story-track').evaluate((el) => {
    const rect = el.getBoundingClientRect()
    return { top: rect.top + window.scrollY, height: rect.height, viewport: window.innerHeight }
  })
  await page.evaluate((y) => window.scrollTo(0, y), track.top + (track.height - track.viewport) * fraction)
  await page.waitForTimeout(350)
}

// 1. Landing hero mid-entrance (light and dark)
for (const theme of ['light', 'dark']) {
  const { context, page } = await newPage({ theme })
  await page.goto(`${APP}/`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.hero-line')
  await page.waitForTimeout(140)
  await page.screenshot({ path: `${OUT}/landing-${theme}-hero-mid-entrance.png` })
  await context.close()
}

// 2. Settled landing captures per theme: hero, pinned story steps, toolkit, full page
for (const theme of ['light', 'dark']) {
  const { context, page } = await newPage({ theme })
  await page.goto(`${APP}/`, { waitUntil: 'networkidle' })
  await settle(page)
  await page.screenshot({ path: `${OUT}/landing-${theme}-hero.png` })

  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: `${OUT}/landing-${theme}-full.png`, fullPage: true })

  await scrollToStory(page, 0.5)
  await page.screenshot({ path: `${OUT}/landing-${theme}-story-step-02.png` })

  await scrollToStory(page, 0.9)
  await page.screenshot({ path: `${OUT}/landing-${theme}-story-step-03.png` })

  await page.locator('.toolkit-section').scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, 240))
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${OUT}/landing-${theme}-toolkit.png` })

  await page.locator('.final-cta').scrollIntoViewIfNeeded()
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${OUT}/landing-${theme}-cta.png` })
  await context.close()
}

// 3. Narrow-screen landing hero (light and dark)
for (const theme of ['light', 'dark']) {
  const { context, page } = await newPage({ theme, viewport: { width: 390, height: 844 } })
  await page.goto(`${APP}/`, { waitUntil: 'networkidle' })
  await settle(page)
  await page.screenshot({ path: `${OUT}/landing-${theme}-mobile-hero.png` })
  await page.screenshot({ path: `${OUT}/landing-${theme}-mobile-full.png`, fullPage: true })
  await context.close()
}

// 4. Dashboard cards mid-stagger
{
  const { context, page } = await newPage({ seed: true })
  await page.goto(`${APP}/dashboard`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.project-card')
  await page.waitForTimeout(220)
  await page.screenshot({ path: `${OUT}/dashboard-cards-mid-stagger.png` })
  await context.close()
}

// 5. Create-project dialog entering
{
  const { context, page } = await newPage({ seed: true })
  await page.goto(`${APP}/dashboard`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  await page.waitForTimeout(80)
  await page.screenshot({ path: `${OUT}/dashboard-dialog-mid-enter.png` })
  await context.close()
}

// 6. Reduced-motion landing (static, stacked story)
for (const theme of ['light', 'dark']) {
  const { context, page } = await newPage({ reducedMotion: 'reduce', theme })
  await page.goto(`${APP}/`, { waitUntil: 'networkidle' })
  await settle(page)
  await page.screenshot({ path: `${OUT}/landing-${theme}-reduced-motion.png` })
  await page.screenshot({ path: `${OUT}/landing-${theme}-reduced-motion-full.png`, fullPage: true })
  await context.close()
}

await browser.close()
console.log(`Saved motion screenshots to ${OUT}`)
if (errors.length) console.log('Page errors:', errors.slice(0, 8))
