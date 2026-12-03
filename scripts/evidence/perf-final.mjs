// Single-page frame-rate probe for the report's performance section.
// Seeds one 11-furniture, three-room guest project (the polygon Living Room
// used elsewhere in the report), opens the 3D view once, samples 10 s in
// studio light and 10 s with the sunlight study enabled, and records the
// page visibility/focus state so a throttled window cannot be mistaken for
// rendering performance.
import { chromium } from 'playwright'

const PREVIEW = 'http://127.0.0.1:4173'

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

const floorPlan = {
  rooms,
  selectedRoomId: 'r1',
  canvas: { width: 14, depth: 11, pixelsPerMeter: 62 },
  snapEnabled: true, snapStep: 0.5, constraintMessage: null,
}
const snapshot = {
  walls,
  floor: { color: '#d9c4a9', roughness: 0.85, metalness: 0.02 },
  ceiling: { color: '#fbf8f3', roughness: 1, metalness: 0 },
  furniture,
  cameraMode: 'orbit',
  firstPerson: {
    moveSpeed: 3, sprintMultiplier: 1.8, jumpVelocity: 4, lookSensitivity: 0.002,
    headBobIntensity: 0.04, headBobFrequency: 8, crouchHeight: 1.2,
  },
  floorPlan: { ...floorPlan, uiMode: 'draw' },
}
const projects = [{
  id: 'room_perf_final', name: 'Performance Probe', createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(), roomCount: 3, snapshot, floorPlan,
}]

const sample = (ms) => new Promise((resolve) => {
  const deltas = []
  let start = null
  let last = null
  const visibilityStart = document.visibilityState
  const focusStart = document.hasFocus()
  const tick = (now) => {
    if (start === null) { start = now; last = now } else { deltas.push(now - last); last = now }
    if (now - start < ms) { requestAnimationFrame(tick); return }
    const sorted = [...deltas].sort((a, b) => a - b)
    const buckets = []
    let acc = 0
    let count = 0
    for (const d of deltas) {
      acc += d
      count += 1
      if (acc >= 1000) { buckets.push(count / (acc / 1000)); acc = 0; count = 0 }
    }
    resolve({
      frames: deltas.length,
      elapsedMs: now - start,
      meanFps: (deltas.length / (now - start)) * 1000,
      minBucketFps: Math.min(...buckets),
      maxBucketFps: Math.max(...buckets),
      buckets,
      maxFrameMs: sorted[sorted.length - 1],
      p95FrameMs: sorted[Math.floor(sorted.length * 0.95)],
      visibilityStart,
      visibilityEnd: document.visibilityState,
      focusStart,
      focusEnd: document.hasFocus(),
    })
  }
  requestAnimationFrame(tick)
})

const headed = process.argv.includes('--headed')
const browser = await chromium.launch({
  headless: !headed,
  args: ['--enable-unsafe-swiftshader', '--force-color-profile=srgb',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows'],
})
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await context.newPage()
await page.goto(`${PREVIEW}/`, { waitUntil: 'load' })
const renderer = await page.evaluate(() => {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
  if (!gl) return { renderer: 'no webgl' }
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  return {
    renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
  }
})
await page.evaluate((data) => {
  window.localStorage.clear()
  window.localStorage.setItem('roometry_guest_mode', 'true')
  window.localStorage.setItem('roometry_guest_rooms', JSON.stringify(data))
}, projects)
await page.goto(`${PREVIEW}/app/room_perf_final`, { waitUntil: 'networkidle' })
await page.waitForSelector('[aria-label="Floor map drawing canvas"]')
await page.getByRole('button', { name: '3D Visualize', exact: true }).click()
await page.waitForSelector('[data-renderer-ready="true"]', { timeout: 60000 })
await page.waitForTimeout(2500)

const studio = await page.evaluate(sample, 10000)

await page.getByText('Sunlight study', { exact: true }).click()
await page.getByLabel('Enable sunlight study').check()
await page.waitForSelector('[data-sunlight="on"]')
const sunElevation = await page.locator('[data-sun-elevation]').getAttribute('data-sun-elevation').catch(() => null)
const sunTime = await page.locator('[data-sun-time]').getAttribute('data-sun-time').catch(() => null)
await page.waitForTimeout(2000)
const sunlight = await page.evaluate(sample, 10000)

console.log(JSON.stringify({ headed, renderer, furniture: furniture.length, rooms: rooms.length, sunElevation, sunTime, studio, sunlight }, null, 2))
await browser.close()
