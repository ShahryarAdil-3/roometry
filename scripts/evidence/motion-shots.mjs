// Captures the motion system mid-animation: hero lines mid-rise, the pinned
// workflow at its second step, dashboard cards mid-stagger, a dialog entering,
// and the reduced-motion landing for comparison.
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

const newPage = async ({ reducedMotion = 'no-preference', seed = false } = {}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion, deviceScaleFactor: 1 })
  await context.addInitScript(({ seed, projects }) => {
    localStorage.setItem('roometry-theme', 'light')
    if (seed) {
      localStorage.setItem('roometry_guest_mode', 'true')
      localStorage.setItem('roometry_guest_rooms', JSON.stringify(projects))
    }
  }, { seed, projects })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
  return { context, page }
}

// 1. Landing hero mid-entrance
{
  const { context, page } = await newPage()
  await page.goto(`${APP}/`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.hero-line')
  await page.waitForTimeout(140)
  await page.screenshot({ path: `${OUT}/landing-hero-mid-entrance.png` })
  await context.close()
}

// 2. Pinned workflow mid-scroll (step 02 active)
{
  const { context, page } = await newPage()
  await page.goto(`${APP}/`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  const track = await page.locator('.workflow-track').evaluate((el) => ({
    top: el.getBoundingClientRect().top + window.scrollY,
    height: el.getBoundingClientRect().height,
  }))
  await page.evaluate((y) => window.scrollTo(0, y), track.top + track.height * 0.5)
  await page.waitForTimeout(750)
  await page.screenshot({ path: `${OUT}/landing-workflow-pinned.png` })
  await context.close()
}

// 3. Dashboard cards mid-stagger
{
  const { context, page } = await newPage({ seed: true })
  await page.goto(`${APP}/dashboard`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.project-card')
  await page.waitForTimeout(220)
  await page.screenshot({ path: `${OUT}/dashboard-cards-mid-stagger.png` })
  await context.close()
}

// 4. Create-project dialog entering
{
  const { context, page } = await newPage({ seed: true })
  await page.goto(`${APP}/dashboard`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  await page.waitForTimeout(80)
  await page.screenshot({ path: `${OUT}/dashboard-dialog-mid-enter.png` })
  await context.close()
}

// 5. Reduced-motion landing (static)
{
  const { context, page } = await newPage({ reducedMotion: 'reduce' })
  await page.goto(`${APP}/`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${OUT}/landing-reduced-motion.png` })
  await context.close()
}

await browser.close()
console.log(`Saved motion screenshots to ${OUT}`)
if (errors.length) console.log('Page errors:', errors.slice(0, 8))
