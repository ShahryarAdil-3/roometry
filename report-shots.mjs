import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const OUT = 'D:/UNI/Final Year Project/FYP_Report/FYP/figures'
await mkdir(OUT, { recursive: true })

const walls = {
  north: { color: '#eee6da', roughness: 0.9, metalness: 0, visible: true },
  south: { color: '#eee6da', roughness: 0.9, metalness: 0, visible: true },
  east: { color: '#e3d7c8', roughness: 0.9, metalness: 0, visible: true },
  west: { color: '#e3d7c8', roughness: 0.9, metalness: 0, visible: true },
}

const pm = 0.5
const furniture = [
  // Living room (r1: 6.5 x 5.2)
  { id: 'f-sofa', type: 'sofa', roomId: 'r1', position: [-1.5, 0, 1.3], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#7d8a96' },
  { id: 'f-ctable', type: 'coffeeTable', roomId: 'r1', position: [-1.5, 0, 0.15], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'f-chair1', type: 'chair', roomId: 'r1', position: [0.55, 0, 0.6], rotation: [0, -0.9, 0], scale: [1, 1, 1] },
  { id: 'f-lamp', type: 'floorLamp', roomId: 'r1', position: [2.55, 0, 1.6], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'f-shelf', type: 'bookshelf', roomId: 'r1', position: [-2.85, 0, -1.55], rotation: [0, 1.5708, 0], scale: [1, 1, 1] },
  // Bedroom (r2: 4.4 x 4.0)
  { id: 'f-bed', type: 'bed', roomId: 'r2', position: [-0.8, 0, -0.8], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#8b9cb3' },
  { id: 'f-wardrobe', type: 'wardrobe', roomId: 'r2', position: [1.6, 0, 0.9], rotation: [0, -1.5708, 0], scale: [1, 1, 1] },
  { id: 'f-desk', type: 'desk', roomId: 'r2', position: [1.1, 0, -1.3], rotation: [0, 1.5708, 0], scale: [1, 1, 1] },
  // Kitchen (r3: 6.5 x 3.4)
  { id: 'f-table', type: 'table', roomId: 'r3', position: [-1.2, 0, 0.1], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'f-kchair1', type: 'chair', roomId: 'r3', position: [-1.2, 0, 0.85], rotation: [0, 3.1416, 0], scale: [1, 1, 1] },
  { id: 'f-kchair2', type: 'chair', roomId: 'r3', position: [-1.2, 0, -0.65], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'f-cabinet', type: 'cabinet', roomId: 'r3', position: [2.4, 0, -0.9], rotation: [0, 0, 0], scale: [1, 1, 1] },
]

const rooms = [
  {
    id: 'r1', name: 'Living Room', x: -5.2, z: -3.2, width: 6.5, depth: 5.2, height: 2.7,
    wallThickness: 0.15, type: 'living', color: null, notes: 'North window, east door to bedroom.',
    doors: [{ id: 'd1', wall: 'east', offset: 0.9, width: 1.0, height: 2.1 }],
    windows: [
      { id: 'w1', wall: 'north', offset: -1.1, width: 2.2, height: 1.3, sill: 0.9 },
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
  snapEnabled: true,
  snapStep: pm,
  constraintMessage: null,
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

const projects = [
  {
    id: 'room_demo_apartment',
    name: 'Maple Street Apartment',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    roomCount: 3,
    snapshot,
    floorPlan,
  },
  {
    id: 'room_demo_studio',
    name: 'Studio Refresh',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 86400000).toISOString(),
    roomCount: 1,
    snapshot: {
      walls, floor: snapshot.floor, ceiling: snapshot.ceiling, furniture: [],
      cameraMode: 'orbit', firstPerson: snapshot.firstPerson,
      floorPlan: {
        rooms: [{
          id: 's1', name: 'Studio', x: -3, z: -2.5, width: 6, depth: 5, height: 2.7,
          wallThickness: 0.15, type: 'living', color: null, notes: '',
          doors: [{ id: 'sd1', wall: 'south', offset: 0, width: 1, height: 2.1 }], windows: [],
        }],
        selectedRoomId: 's1',
        canvas: { width: 10, depth: 9, pixelsPerMeter: 62 },
        snapEnabled: true, snapStep: pm, constraintMessage: null,
      },
    },
    floorPlan: {
      rooms: [{
        id: 's1', name: 'Studio', x: -3, z: -2.5, width: 6, depth: 5, height: 2.7,
        wallThickness: 0.15, type: 'living', color: null, notes: '',
        doors: [{ id: 'sd1', wall: 'south', offset: 0, width: 1, height: 2.1 }], windows: [],
      }],
      selectedRoomId: 's1',
      canvas: { width: 10, depth: 9, pixelsPerMeter: 62 },
      snapEnabled: true, snapStep: pm, constraintMessage: null,
    },
  },
]

const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--force-color-profile=srgb'],
})
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 2,
})
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))

const shot = async (name) => {
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${OUT}/${name}`, animations: 'disabled' })
  console.log('saved', name)
}

// Landing + auth
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' })
await shot('web_f01_landing.png')

await page.goto('http://127.0.0.1:5173/login', { waitUntil: 'networkidle' })
await shot('web_f02_login.png')

// Seed guest projects
await page.evaluate(() => {
  window.localStorage.clear()
  window.localStorage.setItem('roometry_guest_mode', 'true')
})
await page.evaluate((data) => {
  window.localStorage.setItem('roometry_guest_rooms', JSON.stringify(data))
}, projects)

await page.goto('http://127.0.0.1:5173/dashboard', { waitUntil: 'networkidle' })
await page.waitForSelector('.project-card')
await page.waitForTimeout(1200)
await shot('web_f03_dashboard.png')

// Import modal from dashboard
await page.getByRole('button', { name: 'Import Floor Plan', exact: true }).click()
await page.waitForSelector('.fimp-dropzone')
await shot('web_f04_import.png')
await page.getByRole('button', { name: 'Close', exact: true }).click()
await page.waitForTimeout(600)

// Open the rich project
await page.getByText('Maple Street Apartment').first().click()
await page.waitForURL(/\/app\//)
await page.waitForSelector('.floor-map-canvas, [aria-label="Floor map drawing canvas"]')
await page.waitForTimeout(1200)
await shot('web_f05_planner.png')

// Export dialog
await page.getByRole('button', { name: 'Export', exact: true }).click()
await page.waitForSelector('[role="dialog"]')
await page.waitForTimeout(600)
await shot('web_f06_export.png')
await page.getByRole('button', { name: 'Cancel' }).click()
await page.waitForTimeout(400)

// Shortcut help
await page.keyboard.press('?')
await page.waitForSelector('[role="dialog"]')
await shot('web_f07_shortcuts.png')
await page.keyboard.press('Escape')
await page.waitForTimeout(400)

// 3D orbit
await page.getByRole('button', { name: '3D Visualize', exact: true }).click()
await page.waitForSelector('[data-renderer-ready="true"]', { timeout: 60000 })
await page.waitForTimeout(3000)
await shot('web_f08_3d_orbit.png')

// 3D top
const cameraSelect = page.getByLabel('Camera')
await cameraSelect.selectOption('top')
await page.waitForTimeout(2500)
await shot('web_f09_3d_top.png')

// 3D first person
await cameraSelect.selectOption('firstPerson')
await page.waitForTimeout(1200)
await page.locator('canvas').first().click({ position: { x: 700, y: 500 } })
await page.waitForTimeout(1500)
await page.screenshot({ path: `${OUT}/web_f10_3d_firstperson.png`, animations: 'disabled' })
console.log('saved web_f10_3d_firstperson.png')
await page.keyboard.press('Escape')
await page.waitForTimeout(500)

// Back to 2D, choose bedroom, 3D again
await page.getByRole('button', { name: '2D Planner', exact: true }).click()
await page.waitForTimeout(800)
const roomChip = page.locator('.room-chip').filter({ hasText: 'Bedroom' }).first()
if (await roomChip.count()) {
  await roomChip.click()
  await page.waitForTimeout(500)
}
await page.getByRole('button', { name: '3D Visualize', exact: true }).click()
await page.waitForSelector('[data-renderer-ready="true"]', { timeout: 60000 })
await page.waitForTimeout(2500)
await shot('web_f11_3d_bedroom.png')

console.log('pageerrors:', JSON.stringify(errors))
await browser.close()