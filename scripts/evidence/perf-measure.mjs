import { chromium } from 'playwright'

const PREVIEW = 'http://127.0.0.1:4173'
const DEV = 'http://127.0.0.1:5174'
const headed = process.argv.includes('--headed')

const walls = {
  north: { color: '#eee6da', roughness: 0.9, metalness: 0, visible: true },
  south: { color: '#eee6da', roughness: 0.9, metalness: 0, visible: true },
  east: { color: '#e3d7c8', roughness: 0.9, metalness: 0, visible: true },
  west: { color: '#e3d7c8', roughness: 0.9, metalness: 0, visible: true },
}

const furniture = [
  { id: 'f-sofa', type: 'sofa', roomId: 'r1', position: [0, 0, -1.9], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#7d8a96' },
  { id: 'f-ctable', type: 'coffeeTable', roomId: 'r1', position: [0, 0, -0.9], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'f-lamp', type: 'floorLamp', roomId: 'r1', position: [-2.4, 0, -1.6], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'f-shelf', type: 'bookshelf', roomId: 'r1', position: [-2.9, 0, 1.4], rotation: [0, 1.5708, 0], scale: [1, 1, 1] },
  { id: 'f-bed', type: 'bed', roomId: 'r2', position: [-0.8, 0, -0.8], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#8b9cb3' },
  { id: 'f-wardrobe', type: 'wardrobe', roomId: 'r2', position: [1.6, 0, 0.9], rotation: [0, -1.5708, 0], scale: [1, 1, 1] },
  { id: 'f-desk', type: 'desk', roomId: 'r2', position: [1.1, 0, -1.3], rotation: [0, 1.5708, 0], scale: [1, 1, 1] },
  { id: 'f-table', type: 'table', roomId: 'r3', position: [-1.2, 0, 0.1], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'f-kchair1', type: 'chair', roomId: 'r3', position: [-1.2, 0, 0.85], rotation: [0, 3.1416, 0], scale: [1, 1, 1] },
  { id: 'f-kchair2', type: 'chair', roomId: 'r3', position: [-1.2, 0, -0.65], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'f-cabinet', type: 'cabinet', roomId: 'r3', position: [2.4, 0, -0.9], rotation: [0, 0, 0], scale: [1, 1, 1] },
]

const rooms = [
  {
    id: 'r1', name: 'Living Room', x: -5.2, z: -3.2, width: 6.5, depth: 5.2, height: 2.7,
    wallThickness: 0.15, type: 'living', color: null, notes: 'North window, east door to bedroom.',
    vertices: [[-5.2, -3.2], [1.3, -3.2], [1.3, 0.2], [-1.6, 0.2], [-1.6, 2.0], [-5.2, 2.0]],
    doors: [{ id: 'd1', wall: 'east', offset: 0.9, width: 1.0, height: 2.1 }],
    windows: [
      { id: 'w1', wall: 'north', offset: 0, width: 2.2, height: 1.3, sill: 0.9 },
      { id: 'w2', wall: 'south', offset: 1.4, width: 1.6, height: 1.2, sill: 1.0 },
    ],
  },
  {
    id: 'r2', name: 'Bedroom', x: 1.9, z: -3.2, width: 4.4, depth: 4.0, height: 2.7,
    wallThickness: 0.15, type: 'bedroom', color: null, notes: 'Queen bed and wardrobe.',
    doors: [{ id: 'd2', wall: 'west', offset: -0.2, width: 1.0, height: 2.1 }],
    windows: [{ id: 'w3', wall: 'north', offset: 0.4, width: 1.6, height: 1.2, sill: 1.0 }],
  },
  {
    id: 'r3', name: 'Kitchen & Dining', x: -5.2, z: 2.6, width: 6.5, depth: 2.4, height: 2.7,
    wallThickness: 0.15, type: 'kitchen', color: null, notes: 'Dining table for four.',
    doors: [{ id: 'd3', wall: 'east', offset: 0.2, width: 1.0, height: 2.1 }],
    windows: [{ id: 'w4', wall: 'west', offset: 0.2, width: 1.4, height: 1.1, sill: 1.1 }],
  },
]

const canvas = { width: 14, depth: 11, pixelsPerMeter: 62 }
const floorPlan = {
  rooms, selectedRoomId: 'r1', canvas, snapEnabled: true, snapStep: 0.5, constraintMessage: null,
}
const firstPerson = {
  moveSpeed: 3, sprintMultiplier: 1.8, jumpVelocity: 4, lookSensitivity: 0.002,
  headBobIntensity: 0.04, headBobFrequency: 8, crouchHeight: 1.2,
}
const snapshot = {
  walls,
  floor: { color: '#d9c4a9', roughness: 0.85, metalness: 0.02 },
  ceiling: { color: '#fbf8f3', roughness: 1, metalness: 0 },
  furniture,
  cameraMode: 'orbit',
  firstPerson,
  floorPlan: { ...floorPlan, uiMode: 'draw' },
}

const costRoom = {
  id: 'c1', name: 'Cost Study', x: -2.5, z: -2, width: 5, depth: 4, height: 2.7,
  wallThickness: 0.15, type: 'living', color: null, notes: '',
  doors: [], windows: [],
}
const costPlan = {
  rooms: [costRoom], selectedRoomId: 'c1', canvas: { width: 10, depth: 9, pixelsPerMeter: 62 },
  snapEnabled: true, snapStep: 0.5, constraintMessage: null,
}
const costSnapshot = {
  ...snapshot, furniture: [], floorPlan: { ...costPlan, uiMode: 'draw' },
}

const projects = [
  {
    id: 'room_demo_apartment', name: 'Maple Street Apartment',
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), roomCount: 3,
    snapshot, floorPlan,
  },
  {
    id: 'room_cost_demo', name: 'Cost Study',
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), roomCount: 1,
    snapshot: costSnapshot, floorPlan: costPlan,
  },
]

const sampleFrames = () => new Promise((resolve) => {
  const deltas = []
  const buckets = []
  let bucketStart = null
  let bucketFrames = 0
  let start = null
  let last = null
  const tick = (now) => {
    if (start === null) {
      start = now
      last = now
      bucketStart = now
    } else {
      deltas.push(now - last)
      last = now
    }
    bucketFrames += 1
    if (now - bucketStart >= 1000) {
      buckets.push(bucketFrames / ((now - bucketStart) / 1000))
      bucketStart = now
      bucketFrames = 0
    }
    if (now - start < 10000) {
      requestAnimationFrame(tick)
      return
    }
    const sorted = [...deltas].sort((a, b) => a - b)
    const elapsed = now - start
    resolve({
      frames: deltas.length,
      elapsedMs: elapsed,
      meanFps: (deltas.length / elapsed) * 1000,
      buckets,
      minBucketFps: Math.min(...buckets),
      maxFrameMs: sorted[sorted.length - 1],
      p95FrameMs: sorted[Math.floor(sorted.length * 0.95)],
    })
  }
  requestAnimationFrame(tick)
})

const browser = await chromium.launch({
  headless: !headed,
  args: ['--enable-unsafe-swiftshader', '--force-color-profile=srgb', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
})
const out = { headed }

// --- 1. First-load timings, three fresh contexts ---
out.loads = []
out.resources = null
for (let i = 0; i < 3; i += 1) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const page = await context.newPage()
  await page.goto(`${PREVIEW}/`, { waitUntil: 'load' })
  await page.waitForTimeout(1500)
  const data = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0]
    const resources = performance.getEntriesByType('resource').map((entry) => ({
      name: entry.name.split('/').pop(),
      type: entry.initiatorType,
      transfer: entry.transferSize,
      encoded: entry.encodedBodySize,
    }))
    const assets = resources.filter((entry) => /\.(js|css)$/.test(entry.name))
    return {
      dcl: nav.domContentLoadedEventEnd,
      load: nav.loadEventEnd,
      documentTransfer: nav.transferSize,
      scriptCount: assets.filter((entry) => entry.name.endsWith('.js')).length,
      styleCount: assets.filter((entry) => entry.name.endsWith('.css')).length,
      assetTransfer: assets.reduce((sum, entry) => sum + entry.transfer, 0),
      resources,
    }
  })
  out.loads.push({ dcl: data.dcl, load: data.load })
  if (i === 0) {
    out.resources = data.resources
    out.assetTransfer = data.assetTransfer
    out.scriptCount = data.scriptCount
    out.styleCount = data.styleCount
  }
  await context.close()
}

// --- 2. Frame rate in the 3D view (demo project), studio light and sunlight ---
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await context.newPage()
const pageErrors = []
page.on('pageerror', (error) => pageErrors.push(error.message))
await page.goto(`${PREVIEW}/`, { waitUntil: 'load' })
await page.evaluate((data) => {
  window.localStorage.clear()
  window.localStorage.setItem('roometry_guest_mode', 'true')
  window.localStorage.setItem('roometry_guest_rooms', JSON.stringify(data))
}, projects)
await page.goto(`${PREVIEW}/dashboard`, { waitUntil: 'networkidle' })
const card = page.locator('.project-card').filter({ hasText: 'Maple Street Apartment' }).first()
await card.hover()
await card.locator('.project-card-quick-action').click()
await page.waitForURL(/\/app\//)
await page.waitForSelector('[aria-label="Floor map drawing canvas"]')
await page.getByRole('button', { name: '3D Visualize', exact: true }).click()
await page.waitForSelector('[data-renderer-ready="true"]', { timeout: 60000 })
await page.waitForTimeout(2500)
out.fpsStudio = await page.evaluate(sampleFrames)
await page.getByText('Sunlight study', { exact: true }).click()
await page.getByLabel('Enable sunlight study').check()
await page.waitForSelector('[data-sunlight="on"]')
await page.waitForTimeout(2500)
out.sunElevation = Number(await page.locator('.editor-canvas-stage').getAttribute('data-sun-elevation'))
out.fpsSunlight = await page.evaluate(sampleFrames)
out.pageErrors = pageErrors
await context.close()

// --- 3. Cost estimate cross-check in the sidebar ---
const costContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const costPage = await costContext.newPage()
await costPage.goto(`${PREVIEW}/`, { waitUntil: 'load' })
await costPage.evaluate((data) => {
  window.localStorage.clear()
  window.localStorage.setItem('roometry_guest_mode', 'true')
  window.localStorage.setItem('roometry_guest_rooms', JSON.stringify(data))
}, projects)
await costPage.goto(`${PREVIEW}/app/room_cost_demo`, { waitUntil: 'networkidle' })
await costPage.waitForSelector('[aria-label="Floor map drawing canvas"]')
const metricsSummary = costPage.locator('summary', { hasText: 'Design metrics' })
if (await metricsSummary.count()) await metricsSummary.first().click()
await costPage.waitForSelector('.metrics-table')
out.metricsRows = await costPage.locator('.metrics-table tbody tr').allInnerTexts()
out.metricsTotal = await costPage.locator('.metrics-total').innerText()
out.rateLabels = await costPage.locator('.metrics-rate-grid label').allInnerTexts()
await costContext.close()

// --- 4. Importer outline accuracy on the repository fixture geometry ---
const devContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const devPage = await devContext.newPage()
await devPage.goto(`${DEV}/`, { waitUntil: 'load' })
out.importer = await devPage.evaluate(async () => {
  const analyser = await import('/src/utils/floorPlanAnalyser.js')
  const c = document.createElement('canvas')
  c.width = 800
  c.height = 600
  const g = c.getContext('2d')
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 800, 600)
  g.fillStyle = '#151515'
  g.fillRect(60, 50, 680, 12)
  g.fillRect(60, 538, 680, 12)
  g.fillRect(60, 50, 12, 500)
  g.fillRect(728, 50, 12, 500)
  g.fillRect(420, 62, 12, 208)
  g.fillRect(420, 340, 12, 198)
  g.fillRect(432, 300, 128, 12)
  g.fillRect(620, 300, 108, 12)
  g.fillRect(150, 330, 30, 50)
  g.font = '20px sans-serif'
  g.fillText('BEDROOM', 150, 150)
  const image = new Image()
  image.src = c.toDataURL('image/png')
  await image.decode()
  const analysis = analyser.analyseFloorPlan(image, { assumedPlanWidthM: 12 })
  const shoelace = (points) => {
    if (!points || points.length < 3) return null
    let sum = 0
    for (let i = 0; i < points.length; i += 1) {
      const [x1, z1] = points[i]
      const [x2, z2] = points[(i + 1) % points.length]
      sum += x1 * z2 - x2 * z1
    }
    return Math.abs(sum) / 2
  }
  return {
    warnings: analysis.warnings,
    threshold: analysis.threshold,
    planBounds: analysis.planBoundsPx,
    furniture: analysis.furniturePx.length,
    rooms: analysis.roomsPx.map((room) => ({
      minX: room.minX, minY: room.minY, maxX: room.maxX, maxY: room.maxY,
      pixelArea: room.area,
      vertices: room.vertices ? room.vertices.length : 0,
      polygonArea: shoelace(room.vertices),
    })),
  }
})
await devContext.close()

console.log(JSON.stringify(out, null, 2))
await browser.close()
