import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const label = process.argv[2] ?? 'before'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = `D:/UNI/Final Year Project/roometry/screenshots/${label}`
await mkdir(OUT, { recursive: true })

const plan = {
  rooms: [
    { id: 'r1', name: 'Living room', x: -4, z: -3, width: 6, depth: 5, height: 2.8, type: 'living', doors: [{ id: 'd1', wall: 'south', offset: 1, width: 0.9, height: 2.1 }], windows: [{ id: 'w1', wall: 'north', offset: 0, width: 2, height: 1.3, sill: 0.9 }] },
    { id: 'r2', name: 'Kitchen', x: 2, z: -3, width: 4, depth: 5, height: 2.8, type: 'kitchen' },
  ],
  selectedRoomId: 'r1',
  canvas: { width: 18, depth: 14, pixelsPerMeter: 50 },
  snapEnabled: true,
  snapStep: 0.5,
}
const snapshot = {
  floorPlan: { ...plan, uiMode: 'draw' },
  furniture: [
    { id: 'f1', type: 'sofa', roomId: 'r1', position: [-1.5, 0, -1.6], rotation: [0, 0, 0], scale: [1, 1, 1] },
    { id: 'f2', type: 'coffeeTable', roomId: 'r1', position: [-1.5, 0, -0.4], rotation: [0, 0, 0], scale: [1, 1, 1] },
  ],
  cameraMode: 'orbit',
}
const project = {
  id: 'room_shot_1',
  name: 'Maple Street Apartment',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  snapshot,
  floorPlan: plan,
}
const second = {
  ...project,
  id: 'room_shot_2',
  name: 'Studio flat study',
  snapshot: { ...snapshot, floorPlan: { ...plan, selectedRoomId: 'r2' } },
}
const projects = [project, second]

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--force-color-profile=srgb'] })
const errors = []

async function shoot(name, path, { theme = 'light', seed = false, width = 1440, height = 1000, prepare, wait = 900, fullPage = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })
  await context.addInitScript(({ theme, seed, projects }) => {
    localStorage.setItem('roometry-theme', theme)
    if (seed) {
      localStorage.setItem('roometry_guest_mode', 'true')
      localStorage.setItem('roometry_guest_rooms', JSON.stringify(projects))
    }
  }, { theme, seed, projects })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  await page.goto(`${APP}${path}`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  if (fullPage) {
    // Scroll through the page so whileInView sections reveal before the full-page capture.
    await page.evaluate(async () => {
      const step = Math.round(window.innerHeight * 0.6)
      for (let y = 0; y <= document.body.scrollHeight; y += step) {
        window.scrollTo(0, y)
        await new Promise((resolve) => setTimeout(resolve, 120))
      }
      window.scrollTo(0, 0)
    })
    await page.waitForTimeout(500)
  }
  if (prepare) await prepare(page)
  await page.waitForTimeout(wait)
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage })
  await context.close()
}

for (const theme of ['light', 'dark']) {
  await shoot(`landing-${theme}`, '/', { theme, fullPage: true, wait: 1200 })
  await shoot(`login-${theme}`, '/login', { theme })
  await shoot(`dashboard-${theme}`, '/dashboard', { theme, seed: true })
  await shoot(`editor-2d-${theme}`, '/app/room_shot_1', {
    theme, seed: true,
    prepare: async (page) => { await page.waitForSelector('[aria-label="Floor map drawing canvas"]', { timeout: 15000 }).catch(() => {}) },
  })
  await shoot(`editor-3d-${theme}`, '/app/room_shot_1', {
    theme, seed: true,
    prepare: async (page) => {
      await page.waitForSelector('[aria-label="Floor map drawing canvas"]', { timeout: 15000 }).catch(() => {})
      await page.getByRole('button', { name: 'Switch to 3D view', exact: true }).click().catch(() => {})
      await page.waitForTimeout(1800)
    },
    wait: 600,
  })
}

await browser.close()
console.log(`Saved ${label} screenshots to ${OUT}`)
if (errors.length) console.log('Page errors:', errors.slice(0, 8))
