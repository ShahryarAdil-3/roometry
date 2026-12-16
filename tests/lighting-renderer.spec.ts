import { expect, test, type Page } from '@playwright/test'
import type { RootState } from '@react-three/fiber'
import type * as Three from 'three'

test.describe.configure({ timeout: 90_000 })

type RuntimeObject = Three.Object3D & {
  __r3f?: { handlers: { onPointerMove?: (event: { point: Three.Vector3 }) => void; onPointerDown?: (event: { stopPropagation: () => void }) => void } }
}

declare global {
  interface Window {
    __lightingTest: {
      THREE: typeof Three
      state: () => RootState
      store: typeof import('../src/store/useSceneStore').useSceneStore
      floor: () => RuntimeObject
      ghost: () => Three.Mesh
    }
  }
}

const definition = {
  id: 'renderer-floor-lamp', name: 'Renderer lamp', type: 'floorLamp',
  url: '/furniture/floor-lamp.glb', thumbnail: '/furniture/floor-lamp.svg',
  scale: [0.4, 1.6, 0.4], yaw: 0,
  light: { kind: 'floor', mount: 'floor', bulb: [0.1, 0.4, 0.2], intensity: 40, temperature: 2700 },
}
const catalog = [definition,
  { ...definition, id: 'renderer-pendant', type: 'pendantLight', light: { ...definition.light, kind: 'pendant', mount: 'ceiling' } },
  { ...definition, id: 'renderer-table-lamp', type: 'tableLamp', light: { ...definition.light, kind: 'table', mount: 'surface' } },
  { ...definition, id: 'renderer-sconce', type: 'wallSconce', light: { ...definition.light, kind: 'sconce', mount: 'wall' } },
]

async function mountCanvas(page: Page) {
  await page.routeWebSocket('**', (socket) => socket.close())
  await page.route('**/*', (route) => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort())
  await page.route('**/furniture/*.json*', (route) => route.fulfill({ json: catalog }))
  // Real model loading is tested elsewhere. A failed local model must not block lighting.
  await page.route('**/furniture/*.glb', (route) => route.fulfill({ status: 404 }))
  await page.route('**/lighting-renderer-harness', (route) => route.fulfill({ contentType: 'text/html', body: `
    <html><head><style>html,body { margin:0; height:100%; } .editor-canvas-stage { width:100%; height:100%; }</style></head><body><script type="module">
      import RefreshRuntime from '/@react-refresh';
      RefreshRuntime.injectIntoGlobalHook(window);
      window.$RefreshReg$ = () => {};
      window.$RefreshSig$ = () => (type) => type;
      window.__vite_plugin_react_preamble_installed__ = true;
    </script></body></html>` }))
  await page.goto('/lighting-renderer-harness')
  await page.evaluate(async () => {
    const load = (path: string) => import(path)
    const { default: React } = await load('/node_modules/.vite/deps/react.js')
    const { default: { createRoot } } = await load('/node_modules/.vite/deps/react-dom_client.js')
    const fiber = await load('/node_modules/.vite/deps/@react-three_fiber.js')
    const THREE = await load('/node_modules/.vite/deps/three.js')
    const source = await (await fetch('/src/components/canvas/Canvas3D.jsx')).text()
    const storeUrl = source.match(/from ["']([^"']+useSceneStore[^"']+)["']/)?.[1]
    const { useSceneStore: store } = await load(storeUrl!)
    const { default: Canvas3D } = await load('/src/components/canvas/Canvas3D.jsx')
    const first = { id: 'room-a', name: 'First', x: 10, z: 20, width: 6, depth: 6, height: 3,
      wallThickness: 0.12, doors: [], windows: [], type: 'living', color: null, notes: '' }
    const second = { ...first, id: 'room-b', x: 16 }
    store.setState({ furniture: [], importedModels: [], furniturePlacement: null,
      lighting: { enabled: false, exposure: 1, toneMapping: 'aces', daylightIntensity: 1, daylightColor: '#fff4df' },
      sunlight: { enabled: false, latitude: 51.5, date: '2026-06-21', timeMinutes: 720, animate: false },
      floorPlan: { ...store.getState().floorPlan, rooms: [first, second], selectedRoomId: first.id },
    })
    const host = document.createElement('div')
    host.style.cssText = 'position:fixed;inset:0'
    document.body.append(host)
    createRoot(host).render(React.createElement(Canvas3D, { cameraMode: 'top',
      preset: { position: [0, 12, 0.01], target: [0, 0, 0], fov: 45 } }))
    const state = () => [...fiber._roots.values()].at(-1)?.store.getState()
    const floor = () => {
      let found: RuntimeObject | undefined
      state()?.scene.traverse((object: RuntimeObject) => {
        if (object.__r3f?.handlers.onPointerMove && object.__r3f.handlers.onPointerDown) found = object
      })
      return found!
    }
    const ghost = () => {
      let found: Three.Mesh | undefined
      state()?.scene.traverse((object: RuntimeObject) => {
        const mesh = object as Three.Mesh
        if (mesh.isMesh && mesh.renderOrder === 2 && (mesh.material as Three.MeshStandardMaterial).wireframe) found = mesh
      })
      return found!
    }
    window.__lightingTest = { THREE, state, store, floor, ghost }
  })
  await expect(page.locator('[data-renderer-ready="true"]')).toBeVisible()
  await expect.poll(() => page.evaluate(() => Boolean(window.__lightingTest.floor()))).toBe(true)
}

async function enableLighting(page: Page, fixtures = false) {
  await page.evaluate((fixtures) => {
    const { store } = window.__lightingTest
    store.setState({ lighting: { ...store.getState().lighting, enabled: true },
      ...(fixtures ? { furniture: Array.from({ length: 12 }, (_, index) => ({
        id: `lamp-${String(index).padStart(2, '0')}`, type: 'floorLamp', catalogId: 'renderer-floor-lamp',
        roomId: index % 2 ? 'room-b' : 'room-a', position: [0, 0.8, 0], scale: [0.4, 1.6, 0.4], rotation: [0, Math.PI / 2, 0],
        light: { enabled: index !== 0, intensity: 40, temperature: 2700 },
      })) } : {}),
    })
  }, fixtures)
  await expect(page.locator('[data-lighting="on"]')).toHaveAttribute('data-lighting-ready', 'true')
}

async function lights(page: Page) {
  return page.evaluate(() => {
    const h = window.__lightingTest
    h.state().scene.updateMatrixWorld(true)
    const found: { type: string; intensity: number; castShadow: boolean; name: string; position: number[]; target?: number[]; color: number[] }[] = []
    h.state().scene.traverse((object) => {
      const light = object as Three.Light & { target?: Three.Object3D }
      if (light.isLight) found.push({ type: light.type, intensity: light.intensity, castShadow: light.castShadow,
        name: light.name, position: light.getWorldPosition(new h.THREE.Vector3()).toArray(),
        target: light.target?.getWorldPosition(new h.THREE.Vector3()).toArray(), color: light.color.toArray() })
    })
    return found
  })
}

test('lighting is lazy and toggling restores the studio renderer', async ({ page }) => {
  const rigRequests: string[] = []
  page.on('request', (request) => { if (request.url().includes('/LightingRig.jsx')) rigRequests.push(request.url()) })
  await mountCanvas(page)
  expect(rigRequests).toHaveLength(0)
  await enableLighting(page)
  expect(rigRequests.length).toBeGreaterThan(0)
  await page.evaluate(() => {
    const { store } = window.__lightingTest
    store.setState({ lighting: { ...store.getState().lighting, exposure: 2, toneMapping: 'agx' } })
  })
  await expect.poll(() => page.evaluate(() => window.__lightingTest.state().gl.toneMappingExposure)).toBe(2)
  expect(await page.evaluate(() => window.__lightingTest.state().gl.toneMapping === window.__lightingTest.THREE.AgXToneMapping)).toBe(true)
  await page.evaluate(() => {
    const { store } = window.__lightingTest
    store.setState({ lighting: { ...store.getState().lighting, enabled: false } })
  })
  await expect(page.locator('[data-lighting="off"]')).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.__lightingTest.state().gl.toneMappingExposure)).toBe(1)
  expect(await page.evaluate(() => window.__lightingTest.state().gl.toneMapping === window.__lightingTest.THREE.ACESFilmicToneMapping)).toBe(true)
  expect((await lights(page)).map((light) => light.type).sort()).toEqual(['AmbientLight', 'DirectionalLight', 'DirectionalLight', 'HemisphereLight', 'SpotLight'].sort())
})

test('enabled scene has bounded warm spotlights across all room origins, never studio fill', async ({ page }) => {
  await mountCanvas(page)
  await enableLighting(page, true)
  await expect(page.locator('[data-lighting="on"]')).toHaveAttribute('data-fixture-lights', '8')
  await expect(page.locator('[data-lighting="on"]')).toHaveAttribute('data-shadow-lights', '3')
  const result = await lights(page)
  const fixtures = result.filter((light) => light.type === 'SpotLight')
  expect(fixtures).toHaveLength(8)
  expect(fixtures.filter((light) => light.castShadow)).toHaveLength(3)
  expect(result.filter((light) => light.type !== 'SpotLight').map((light) => light.type)).toEqual(['DirectionalLight'])
  expect(fixtures.some((light) => light.position[0] > 5)).toBe(true)
  for (const light of fixtures) {
    expect(light.intensity).toBe(88)
    expect(light.color[0]).toBeGreaterThan(light.color[2])
    expect(light.target![1]).toBeLessThan(light.position[1])
  }
  const bulbs = await page.evaluate(() => {
    const h = window.__lightingTest
    const found: number[][] = []
    h.state().scene.traverse((object) => {
      if (object.name === 'fixture-bulb:lamp-01') found.push(object.getWorldPosition(new h.THREE.Vector3()).toArray())
    })
    return found
  })
  expect(bulbs).toHaveLength(1)
  expect(bulbs[0][0]).toBeCloseTo(6.08, 5)
  expect(bulbs[0][1]).toBeCloseTo(1.44, 5)
  expect(bulbs[0][2]).toBeCloseTo(-0.04, 5)
  await page.evaluate(() => {
    const { store } = window.__lightingTest
    store.setState({ furniture: store.getState().furniture.map((item) => ({ ...item, light: { ...item.light!, enabled: false } })) })
  })
  await expect(page.locator('[data-lighting="on"]')).toHaveAttribute('data-fixture-lights', '0')
  expect((await lights(page)).map((light) => light.type)).toEqual(['DirectionalLight'])
})

test('sun follows lighting time even with study disabled and is dark below the horizon', async ({ page }) => {
  await mountCanvas(page)
  await enableLighting(page)
  const day = await lights(page)
  expect(day).toHaveLength(1)
  expect(day[0].intensity).toBeGreaterThan(0)
  await page.evaluate(() => {
    const { store } = window.__lightingTest
    store.setState({ sunlight: { ...store.getState().sunlight, timeMinutes: 0 } })
  })
  await expect(page.locator('[data-sun-time="0"]')).toHaveAttribute('data-sunlight', 'off')
  await expect.poll(async () => (await lights(page))[0].intensity).toBe(0)
  expect(Number(await page.locator('[data-sun-time="0"]').getAttribute('data-sun-elevation'))).toBeLessThan(0)
  await page.evaluate(() => {
    const { store } = window.__lightingTest
    store.setState({ sunlight: { ...store.getState().sunlight, animate: true } })
  })
  await expect.poll(() => page.evaluate(() => window.__lightingTest.store.getState().sunlight.timeMinutes)).toBeGreaterThan(0)
})

test('orbit lighting keeps polygon roof shadow blockers and physical walls', async ({ page }) => {
  await mountCanvas(page)
  await enableLighting(page)
  const result = await page.evaluate(() => {
    const h = window.__lightingTest
    const casters: Three.Mesh[] = []
    h.state().scene.updateMatrixWorld(true)
    h.state().scene.traverse((object) => { const mesh = object as Three.Mesh; if (mesh.isMesh && mesh.castShadow) casters.push(mesh) })
    const roof = casters.filter((mesh) => mesh.getWorldPosition(new h.THREE.Vector3()).y >= 2.99)
    const rays = [0, 6].map((x) => new h.THREE.Raycaster(new h.THREE.Vector3(x, 4, 0), new h.THREE.Vector3(0, -1, 0), 0, 2).intersectObjects(roof).length)
    return { rays, walls: casters.filter((mesh) => mesh.geometry.type === 'BoxGeometry').length,
      invisibleRoof: roof.filter((mesh) => !Array.isArray(mesh.material) && !mesh.material.colorWrite).length }
  })
  expect(result.rays.every((hits) => hits > 0)).toBe(true)
  expect(result.walls).toBeGreaterThanOrEqual(8)
  expect(result.invisibleRoof).toBeGreaterThanOrEqual(2)
})

async function preview(page: Page, catalogId: string, scale: [number, number, number], point = [0, 0]) {
  await page.evaluate(({ catalogId, scale }) => {
    window.__lightingTest.store.getState().setFurniturePlacement({ type: 'floorLamp', catalogId, roomId: 'room-a',
      scale, rotationY: 0, snapToGrid: false, light: { enabled: false, intensity: 35, temperature: 3000 } })
  }, { catalogId, scale })
  await expect(page.locator('.placement-hud')).toBeVisible()
  await page.evaluate((point) => {
    const h = window.__lightingTest
    h.floor().__r3f!.handlers.onPointerMove!({ point: new h.THREE.Vector3(point[0], 0, point[1]) })
  }, point)
  await expect.poll(() => page.evaluate(() => Boolean(window.__lightingTest.ghost()))).toBe(true)
}

test('fixture placement preserves catalog/light fields and mount-aware heights', async ({ page }) => {
  await mountCanvas(page)
  await enableLighting(page)
  await preview(page, 'renderer-pendant', [0.4, 0.8, 0.4])
  expect(await page.evaluate(() => window.__lightingTest.ghost().position.y)).toBeCloseTo(2.6, 5)
  await page.evaluate(() => window.__lightingTest.floor().__r3f!.handlers.onPointerDown!({ stopPropagation() {} }))
  expect(await page.evaluate(() => window.__lightingTest.store.getState().furniture.at(-1))).toMatchObject({
    catalogId: 'renderer-pendant', light: { enabled: false, intensity: 35, temperature: 3000 }, position: [0, 2.6, 0],
  })
  await page.evaluate(() => {
    const { store } = window.__lightingTest
    store.setState({ furniture: [{ id: 'support', type: 'table', roomId: 'room-a', position: [0, 0.375, 0], scale: [2, 0.75, 2], rotation: [0, 0, 0] }] })
  })
  await preview(page, 'renderer-table-lamp', [0.4, 0.6, 0.4], [0.1, 0.1])
  expect(await page.evaluate(() => window.__lightingTest.ghost().position.y)).toBeCloseTo(1.05, 5)
  await expect(page.locator('.placement-hud-warning')).toHaveCount(0)
  await page.evaluate(() => window.__lightingTest.floor().__r3f!.handlers.onPointerDown!({ stopPropagation() {} }))
  expect(await page.evaluate(() => window.__lightingTest.store.getState().furniture.at(-1)?.catalogId)).toBe('renderer-table-lamp')
})

test('sconce snaps inward to the nearest polygon edge and faces the room', async ({ page }) => {
  await mountCanvas(page)
  await enableLighting(page)
  await preview(page, 'renderer-sconce', [0.4, 0.6, 0.2], [2.8, 0.6])
  const ghost = await page.evaluate(() => ({ position: window.__lightingTest.ghost().position.toArray(), yaw: window.__lightingTest.ghost().rotation.y }))
  expect(ghost.position[0]).toBeCloseTo(2.89, 2)
  expect(ghost.yaw).toBeCloseTo(-Math.PI / 2, 5)
  expect(ghost.position[1]).toBeGreaterThan(0.3)
})
