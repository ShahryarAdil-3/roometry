// Re-captures Figures 5.5 (planner with corner handles) and 5.8 (3D orbit
// with shadows and the sunlight controls) from the production preview build
// at 1440x1000, deviceScaleFactor 2, matching the existing figure files.
import { chromium } from 'playwright'

const OUT = 'D:/UNI/Final Year Project/FYP_Report/FYP/figures'
const APP = 'http://127.0.0.1:4173'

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
  id: 'room_demo_apartment', name: 'Maple Street Apartment',
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  roomCount: 3, snapshot, floorPlan,
}]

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

await page.goto(`${APP}/`, { waitUntil: 'load' })
await page.evaluate((data) => {
  window.localStorage.clear()
  window.localStorage.setItem('roometry_guest_mode', 'true')
  window.localStorage.setItem('roometry_guest_rooms', JSON.stringify(data))
}, projects)
await page.goto(`${APP}/app/room_demo_apartment`, { waitUntil: 'networkidle' })
await page.waitForSelector('[aria-label="Floor map drawing canvas"]')
await page.evaluate(() => document.fonts.ready)
await page.waitForTimeout(1500)

// Figure 5.5: corner editing on the non-rectangular Living Room.
const editBtn = page.getByRole('button', { name: 'Edit room corners', exact: true })
await editBtn.click()
await page.waitForSelector('.plan-vertex')
const handleCount = await page.locator('.plan-vertex').count()
await page.waitForTimeout(900)
await page.screenshot({ path: `${OUT}/web_f05_planner.png`, animations: 'disabled' })
console.log('saved web_f05_planner.png, corner handles:', handleCount)

// Leave corner mode before the 3D shot.
await page.getByRole('button', { name: 'Finish editing corners', exact: true }).click()
await page.waitForTimeout(400)

// Figure 5.8: 3D cutaway with sunlight enabled and its controls visible.
await page.getByRole('button', { name: '3D Visualize', exact: true }).click()
await page.waitForSelector('[data-renderer-ready="true"]', { timeout: 90000 })
await page.waitForTimeout(2200)
await page.locator('summary', { hasText: 'Materials' }).click()
const southToggle = page.locator('.wall-row').filter({ hasText: 'south' }).locator('input[type="checkbox"]')
const northToggle = page.locator('.wall-row').filter({ hasText: 'north' }).locator('input[type="checkbox"]')
await southToggle.uncheck()
await northToggle.uncheck()
await page.waitForTimeout(1800)
await page.locator('summary', { hasText: 'Materials' }).click()
await page.waitForTimeout(300)
await page.getByText('Sunlight study', { exact: true }).click()
await page.getByLabel('Enable sunlight study').check()
await page.waitForSelector('[data-sunlight="on"]')
// Mid-morning in June: the sun lights the floor through the open top and
// throws furniture shadows toward the camera, where they are visible.
await page.locator('input[type="date"]').fill('2026-06-21')
await page.locator('.sun-time-slider').fill('600')
await page.waitForTimeout(1500)
await page.evaluate(() => document.querySelector('.controls-stack')?.scrollTo(0, 0))
// Same orbit swing as the previous figure so the framing stays comparable.
await page.mouse.move(800, 560)
await page.mouse.down()
await page.mouse.move(960, 560, { steps: 10 })
await page.mouse.up()
await page.waitForTimeout(2500)
await page.evaluate(() => document.querySelector('.controls-stack')?.scrollTo(0, 0))
await page.waitForTimeout(600)
await page.screenshot({ path: `${OUT}/web_f08_3d_orbit.png`, animations: 'disabled' })
console.log('saved web_f08_3d_orbit.png')
console.log('sun state:', await page.locator('[data-sunlight]').first().evaluate((el) => ({
  sunlight: el.getAttribute('data-sunlight'),
  elevation: el.getAttribute('data-sun-elevation'),
  time: el.getAttribute('data-sun-time'),
})))

console.log('pageerrors:', JSON.stringify(errors))
await browser.close()
