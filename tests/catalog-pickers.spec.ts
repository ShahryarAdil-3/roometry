import { expect, test, type Page } from '@playwright/test'

// Complete local metadata fixtures: real asset acquisition is deliberately not required here.
const materials = [
  { id: 'test-oak', name: 'Natural oak', category: 'Wood', thumbnail: '/materials/test-oak/thumbnail.jpg',
    albedo: '/materials/test-oak/albedo.jpg', roughnessMap: '/materials/test-oak/roughness.jpg',
    normalMap: '/materials/test-oak/normal.jpg', tileSize: [2, 2], source: 'https://ambientcg.com/view?id=WoodFloor051',
    author: 'ambientCG', license: 'CC0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  { id: 'test-plaster', name: 'Warm plaster', category: 'Plaster', thumbnail: '/materials/test-plaster/thumbnail.jpg',
    albedo: '/materials/test-plaster/albedo.jpg', roughnessMap: '/materials/test-plaster/roughness.jpg',
    normalMap: '/materials/test-plaster/normal.jpg', tileSize: [1, 1], source: 'https://ambientcg.com/view?id=Plaster001',
    author: 'ambientCG', license: 'CC0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' },
]
const furniture = [
  { id: 'test-sofa-oat', name: 'Oat sofa', type: 'sofa', category: 'Seating', url: '/furniture/test-sofa-oat/model.glb',
    thumbnail: '/furniture/test-sofa-oat/thumbnail.jpg', scale: [2.1, 0.85, 0.95], yaw: 0.3,
    source: 'https://poly.pizza/', license: 'CC0' },
  { id: 'test-sofa-slate', name: 'Slate sofa', type: 'sofa', category: 'Seating', url: '/furniture/test-sofa-slate/model.glb',
    thumbnail: '/furniture/test-sofa-slate/thumbnail.jpg', scale: [2.2, 0.9, 1], yaw: 0,
    source: 'https://poly.pizza/', license: 'CC0' },
  { id: 'test-lamp', name: 'Linen floor lamp', type: 'floorLamp', category: 'Lighting', url: '/furniture/test-lamp/model.glb',
    thumbnail: '/furniture/test-lamp/thumbnail.jpg', scale: [0.4, 1.6, 0.4], yaw: 0,
    light: { kind: 'point', mount: 'floor', bulb: [0, 0.4, 0], intensity: 40, temperature: 2700 },
    source: 'https://poly.pizza/', license: 'CC0' },
]

type CatalogStore = typeof import('../src/store/useSceneStore').useSceneStore
// The harness mounts the production sidebar, but no renderer or cloud/project services.
declare global { interface Window { __catalogStore: CatalogStore } }

async function mountSidebar(page: Page) {
  await page.routeWebSocket('**', (socket) => socket.close())
  await page.route('**/catalog-ui-harness', (route) => route.fulfill({ contentType: 'text/html', body: `
    <html><head><link rel="stylesheet" href="/src/styles/controls.css"></head><body style="margin:0">
    <script type="module">
      import RefreshRuntime from '/@react-refresh';
      RefreshRuntime.injectIntoGlobalHook(window);
      window.$RefreshReg$ = () => {};
      window.$RefreshSig$ = () => (type) => type;
      window.__vite_plugin_react_preamble_installed__ = true;
    </script></body></html>` }))
  await page.goto('/catalog-ui-harness')
  await page.evaluate(async () => {
    localStorage.clear()
    const load = (path: string) => import(path)
    const { default: React } = await load('/node_modules/.vite/deps/react.js')
    const { default: { createRoot } } = await load('/node_modules/.vite/deps/react-dom_client.js')
    const sidebarPath = '/src/components/layout/Sidebar/SceneControls.jsx'
    const source = await (await fetch(sidebarPath)).text()
    const storePath = source.match(/from ["']([^"']+useSceneStore[^"']+)["']/)?.[1]
    if (!storePath) throw new Error('Cannot locate the sidebar store import')
    const { useSceneStore } = await load(storePath)
    const room = { id: 'catalog-room', name: 'Catalog room', x: 0, z: 0, width: 6, depth: 5,
      height: 3, wallThickness: 0.12, doors: [], windows: [], type: 'living', color: null, notes: '' }
    const otherRoom = { ...room, id: 'other-room' }
    useSceneStore.setState({ furniture: [], importedModels: [], furniturePlacement: null,
      floorPlan: { ...useSceneStore.getState().floorPlan, rooms: [room, otherRoom], selectedRoomId: room.id, uiMode: 'visualize' } })
    window.__catalogStore = useSceneStore
    const { default: SceneControls } = await load(sidebarPath)
    const host = document.createElement('div')
    host.style.cssText = 'width:360px;height:100vh;--surface-bg:#fbf8f2;--surface-soft-bg:#f3eee5;--surface-border:#d8d0c4;--page-text:#303b46;--text-secondary:#4b5661;--text-muted:#62686e;--primary:#6b705b;--primary-light:#e7e8de;--text-accent:#43503e;--control-radius:10px;--font-display:Georgia;box-sizing:border-box'
    document.body.append(host)
    createRoot(host).render(React.createElement(SceneControls, { onHide() {} }))
  })
  await expect(page.getByRole('button', { name: 'Visual Tools', exact: true })).toBeVisible()
}

async function mockCatalogs(page: Page, requests: string[], failFurniture = false) {
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (/^\/(materials|furniture)\//.test(path)) requests.push(path)
  })
  await page.route('**/materials/catalog.json', (route) => route.fulfill({ json: materials }))
  let furnitureCalls = 0
  await page.route('**/furniture/catalog.json', (route) => {
    furnitureCalls++
    return failFurniture && furnitureCalls === 1
      ? route.fulfill({ status: 503, body: 'Unavailable' }) : route.fulfill({ json: furniture })
  })
  await page.route(/\/(materials|furniture)\/[^/]+\/thumbnail\.jpg$/, (route) => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect width="160" height="120" fill="#d7c5a6"/></svg>',
  }))
}

const section = (page: Page, title: string) => page.locator('details.control-section').filter({ has: page.locator('summary', { hasText: title }) })
const placement = (page: Page) => page.evaluate(() => window.__catalogStore.getState().furniturePlacement)

test('materials replace every URL import with a searchable local surface picker', async ({ page }) => {
  const requests: string[] = []
  await mockCatalogs(page, requests)
  await mountSidebar(page)
  await section(page, 'Materials').locator('summary').click()
  await expect(page.getByText(/Texture URL/)).toHaveCount(0)
  await expect(page.locator('input[placeholder*="https://"], input[placeholder*="Texture URL"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Choose material', exact: true }).click()
  await page.getByRole('searchbox', { name: 'Search materials' }).fill('oak')
  await expect(page.getByRole('button', { name: 'Apply Warm plaster', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Apply Natural oak', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.__catalogStore.getState().floor)).toMatchObject({ materialId: 'test-oak', textureScale: 1, textureRotation: 0 })
  await page.getByLabel('Surface target', { exact: true }).selectOption('ceiling')
  await page.getByRole('button', { name: 'Choose material', exact: true }).click()
  await page.getByLabel('Material category', { exact: true }).selectOption('Plaster')
  await page.getByRole('button', { name: 'Apply Warm plaster', exact: true }).click()
  expect(await page.evaluate(() => window.__catalogStore.getState().ceiling.materialId)).toBe('test-plaster')
  await page.getByLabel('Surface target', { exact: true }).selectOption('north')
  await page.getByRole('button', { name: 'Choose material', exact: true }).click()
  await page.getByRole('button', { name: 'Apply Natural oak', exact: true }).click()
  await page.getByLabel('Texture scale', { exact: true }).fill('2')
  await page.getByLabel('Texture rotation', { exact: true }).fill('90')
  expect(await page.evaluate(() => window.__catalogStore.getState().walls.north)).toMatchObject({ materialId: 'test-oak', textureScale: 2, textureRotation: 90 })
  await page.getByLabel('Surface target', { exact: true }).selectOption('walls')
  await page.getByRole('button', { name: 'Choose material', exact: true }).click()
  await page.getByRole('button', { name: 'Apply Warm plaster', exact: true }).click()
  expect(await page.evaluate(() => Object.values(window.__catalogStore.getState().walls).map((wall) => wall.materialId))).toEqual(Array(4).fill('test-plaster'))
  await page.getByRole('button', { name: 'Clear material', exact: true }).click()
  expect(await page.evaluate(() => Object.values(window.__catalogStore.getState().walls).every((wall) => !wall.materialId))).toBe(true)
  for (const label of ['Floor Preset', 'Ceiling Preset', 'Wall Preset (all walls)']) await expect(page.getByLabel(label, { exact: true })).toBeVisible()
  expect(requests.some((path) => /\/(albedo|normal|roughness)\./.test(path))).toBe(false)
})

test('collapsed sections fetch nothing and catalog placement preserves identity without GLB downloads', async ({ page }) => {
  const requests: string[] = []
  await mockCatalogs(page, requests)
  await mountSidebar(page)
  expect(requests).toEqual([])
  await section(page, 'Furniture').locator('summary').click()
  await page.getByRole('searchbox', { name: 'Search furniture' }).fill('oat')
  await page.getByRole('button', { name: 'Place Oat sofa', exact: true }).click()
  expect(await placement(page)).toMatchObject({ type: 'sofa', catalogId: 'test-sofa-oat', roomId: 'catalog-room', scale: [2.1, 0.85, 0.95], rotationY: 0.3 })
  await page.getByRole('searchbox', { name: 'Search furniture' }).fill('slate')
  await page.getByRole('button', { name: 'Place Slate sofa', exact: true }).click()
  expect(await placement(page)).toMatchObject({ catalogId: 'test-sofa-slate' })
  await page.getByRole('button', { name: 'Place Slate sofa', exact: true }).click()
  expect(await placement(page)).toBeNull()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('roometry-recent-furniture')!).map((item: { catalogId?: string }) => item.catalogId))).toEqual(['test-sofa-slate', 'test-sofa-oat'])
  await page.getByRole('searchbox', { name: 'Search furniture' }).fill('')
  await page.getByLabel('Furniture category', { exact: true }).selectOption('Lighting')
  await expect(page.getByRole('button', { name: 'Place Oat sofa', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Place Linen floor lamp', exact: true }).click()
  expect(await placement(page)).toMatchObject({ catalogId: 'test-lamp', light: { enabled: true, intensity: 40, temperature: 2700 } })
  await page.getByRole('button', { name: 'Place sofa', exact: true }).click()
  expect(await placement(page)).toMatchObject({ catalogId: 'test-sofa-oat' })
  for (const type of ['chair', 'table', 'bed', 'desk', 'cabinet']) await expect(page.getByRole('button', { name: `Place ${type}`, exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Upload .glb', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Load sample', exact: true })).toBeVisible()
  const thumbs = page.locator('.asset-picker img')
  expect(await thumbs.count()).toBeGreaterThan(0)
  for (const thumb of await thumbs.all()) {
    await expect(thumb).toHaveAttribute('loading', 'lazy')
    await expect(thumb).toHaveAttribute('width', '160')
    await expect(thumb).toHaveAttribute('height', '120')
    await expect(thumb).not.toHaveAttribute('fetchpriority', 'low')
  }
  expect(requests.filter((path) => path.endsWith('.glb'))).toEqual([])
  await section(page, 'Furniture').locator('summary').click()
  await expect(page.locator('.asset-picker')).toHaveCount(0)
})

test('catalog failures retry and an empty search is recoverable with legacy defaults', async ({ page }) => {
  await mockCatalogs(page, [], true)
  await mountSidebar(page)
  await section(page, 'Furniture').locator('summary').click()
  await expect(page.getByRole('alert')).toContainText(/catalog|library/i)
  await page.getByRole('button', { name: 'Place chair', exact: true }).click()
  expect(await placement(page)).toMatchObject({ type: 'chair' })
  await page.getByRole('button', { name: 'Retry furniture catalog', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Place Oat sofa', exact: true })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search furniture' }).fill('no such furniture')
  await expect(page.getByRole('status')).toContainText('No matching furniture')
  await page.getByRole('button', { name: 'Reset filters', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Place Oat sofa', exact: true })).toBeVisible()
})

test('lighting toggle stays reachable and controls only fixtures in the selected room', async ({ page }) => {
  await mockCatalogs(page, [])
  await mountSidebar(page)
  const toggle = page.getByRole('checkbox', { name: 'Enable lighting mode', exact: true })
  await expect(toggle).toBeVisible()
  await expect(toggle).not.toBeChecked()
  await toggle.check()
  await page.getByLabel('Exposure', { exact: true }).fill('1.5')
  await page.getByLabel('Tone mapping', { exact: true }).selectOption('agx')
  await page.getByLabel('Daylight intensity', { exact: true }).fill('0.5')
  await page.getByLabel('Daylight color', { exact: true }).fill('#ffccaa')
  expect(await page.evaluate(() => window.__catalogStore.getState().lighting)).toMatchObject({ enabled: true, exposure: 1.5, toneMapping: 'agx', daylightIntensity: 0.5, daylightColor: '#ffccaa' })
  await page.getByRole('button', { name: 'Night', exact: true }).click()
  expect(await page.evaluate(() => window.__catalogStore.getState().sunlight.timeMinutes)).toBe(1320)
  await page.evaluate(() => {
    window.__catalogStore.setState({ furniture: [
      { id: 'lamp', label: 'Reading lamp', type: 'floorLamp', roomId: 'catalog-room', catalogId: 'test-lamp', position: [0, 0.8, 0], rotation: [0, 0, 0], scale: [0.4, 1.6, 0.4], light: { enabled: true, intensity: 40, temperature: 2700 } },
      { id: 'legacy', label: 'Legacy lamp', type: 'floorLamp', roomId: 'catalog-room', position: [1, 0.8, 0], rotation: [0, 0, 0], scale: [0.4, 1.6, 0.4] },
      { id: 'elsewhere', label: 'Other room lamp', type: 'floorLamp', roomId: 'other-room', position: [0, 0.8, 0], rotation: [0, 0, 0], scale: [0.4, 1.6, 0.4] },
    ] })
  })
  await expect(page.getByRole('checkbox', { name: 'Reading lamp on', exact: true })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Legacy lamp on', exact: true })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Other room lamp on', exact: true })).toHaveCount(0)
  await page.getByLabel('Reading lamp intensity', { exact: true }).fill('80')
  await page.getByLabel('Reading lamp temperature', { exact: true }).fill('6500')
  await page.getByRole('checkbox', { name: 'Reading lamp on', exact: true }).uncheck()
  expect(await page.evaluate(() => window.__catalogStore.getState().furniture.find((item) => item.id === 'lamp')!.light)).toMatchObject({ enabled: false, intensity: 80, temperature: 6500 })
  await expect(page.getByText(/3 shadowed.*8 direct/)).toBeVisible()
})
