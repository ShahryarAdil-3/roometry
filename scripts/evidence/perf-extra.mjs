import { chromium } from 'playwright'

const PREVIEW = 'http://127.0.0.1:4173'
const headed = process.argv.includes('--headed')

// Reuse the same seeded project as perf-measure.mjs by reading it from the page is
// not possible; keep a minimal single-room plan for the renderer/FPS probe.
const room = {
  id: 'r1', name: 'Living Room', x: -3, z: -2.5, width: 6, depth: 5, height: 2.7,
  wallThickness: 0.15, type: 'living', color: null, notes: '',
  doors: [], windows: [],
}
const walls = {
  north: { color: '#eee6da', roughness: 0.9, metalness: 0, visible: true },
  south: { color: '#eee6da', roughness: 0.9, metalness: 0, visible: true },
  east: { color: '#e3d7c8', roughness: 0.9, metalness: 0, visible: true },
  west: { color: '#e3d7c8', roughness: 0.9, metalness: 0, visible: true },
}
const furniture = [
  { id: 'f1', type: 'sofa', roomId: 'r1', position: [0, 0, -1.6], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'f2', type: 'coffeeTable', roomId: 'r1', position: [0, 0, -0.4], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'f3', type: 'bed', roomId: 'r2', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'f4', type: 'wardrobe', roomId: 'r2', position: [1.4, 0, 1.0], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'f5', type: 'desk', roomId: 'r3', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
]
const floorPlan = {
  rooms: [
    room,
    { ...room, id: 'r2', name: 'Bedroom', x: 3.4, z: -2.5, width: 4, depth: 4 },
    { ...room, id: 'r3', name: 'Kitchen', x: -3, z: 2.8, width: 6, depth: 2.4 },
  ],
  selectedRoomId: 'r1', canvas: { width: 14, depth: 11, pixelsPerMeter: 62 },
  snapEnabled: true, snapStep: 0.5, constraintMessage: null,
}
const snapshot = {
  walls, floor: { color: '#d9c4a9', roughness: 0.85, metalness: 0.02 },
  ceiling: { color: '#fbf8f3', roughness: 1, metalness: 0 },
  furniture, cameraMode: 'orbit',
  floorPlan: { ...floorPlan, uiMode: 'draw' },
}
const projects = [{
  id: 'room_probe', name: 'Probe', createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(), roomCount: 3, snapshot, floorPlan,
}]

const sample = () => new Promise((resolve) => {
  const deltas = []
  let start = null
  let last = null
  const tick = (now) => {
    if (start === null) { start = now; last = now } else { deltas.push(now - last); last = now }
    if (now - start < 10000) { requestAnimationFrame(tick); return }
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
      meanFps: (deltas.length / (now - start)) * 1000,
      minBucketFps: Math.min(...buckets),
      buckets,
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
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await context.newPage()
await page.goto(`${PREVIEW}/`, { waitUntil: 'load' })
const renderer = await page.evaluate(() => {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
  if (!gl) return { renderer: 'no webgl', vendor: null }
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  return {
    renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    version: gl.getParameter(gl.VERSION),
  }
})
await page.evaluate((data) => {
  window.localStorage.clear()
  window.localStorage.setItem('roometry_guest_mode', 'true')
  window.localStorage.setItem('roometry_guest_rooms', JSON.stringify(data))
}, projects)
await page.goto(`${PREVIEW}/app/room_probe`, { waitUntil: 'networkidle' })
await page.waitForSelector('[aria-label="Floor map drawing canvas"]')
await page.getByRole('button', { name: '3D Visualize', exact: true }).click()
await page.waitForSelector('[data-renderer-ready="true"]', { timeout: 60000 })
await page.waitForTimeout(2500)
const fps = await page.evaluate(sample)
console.log(JSON.stringify({ headed, renderer, fps }, null, 2))
await browser.close()
