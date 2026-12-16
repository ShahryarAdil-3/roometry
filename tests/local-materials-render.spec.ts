import { expect, test, type Page } from '@playwright/test'
import type { RootState } from '@react-three/fiber'
import type * as Three from 'three'

test.describe.configure({ timeout: 60_000 })

type RuntimeMesh = Three.Mesh & { material: Three.MeshStandardMaterial & { colorWrite?: boolean } }

declare global {
  interface Window {
    __materialRender: {
      THREE: typeof Three
      state: () => RootState
      store: typeof import('../src/store/useSceneStore').useSceneStore
    }
  }
}

const room = {
  id: 'materials-room', name: 'Materials', x: 0, z: 0, width: 4, depth: 2, height: 3,
  wallThickness: 0.12, doors: [], windows: [], type: 'living', color: null, notes: '',
  vertices: [[0, 0], [4, 0], [4, 2], [0, 2]] as [number, number][],
}
const catalog = [{
  id: 'test-oak', name: 'Test oak', category: 'wood', albedo: '/materials/test/albedo.png',
  roughnessMap: '/materials/test/rough.png', normalMap: '/materials/test/normal.png',
  thumbnail: '/materials/test/thumb.png', tileSize: [2, 1], roughness: 0.6, metalness: 0,
  source: 'fixture', author: 'fixture', license: 'CC0', licenseUrl: 'https://example.invalid/license',
}]
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGP4DwQACfsD/fteaysAAAAASUVORK5CYII=', 'base64')

async function mountMaterials(page: Page, catalogRequests: number[], roomFixture: typeof room = room) {
  await page.routeWebSocket('**', (socket) => socket.close())
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) return route.abort()
    if (url.pathname === '/materials/catalog.json') {
      catalogRequests.push(1)
      return route.fulfill({ json: catalog })
    }
    if (url.pathname.startsWith('/materials/test/')) {
      catalogRequests.push(1)
      return route.fulfill({ contentType: 'image/png', body: PNG })
    }
    return route.continue()
  })
  await page.route('**/materials-render-harness', (route) => route.fulfill({ contentType: 'text/html', body: `
    <html><head><style>html,body { margin:0; height:100%; }</style></head><body><script type="module">
      import RefreshRuntime from '/@react-refresh';
      RefreshRuntime.injectIntoGlobalHook(window);
      window.$RefreshReg$ = () => {};
      window.$RefreshSig$ = () => (type) => type;
      window.__vite_plugin_react_preamble_installed__ = true;
    </script></body></html>` }))
  await page.goto('/materials-render-harness')
  await page.evaluate(async (roomFixture) => {
    const load = (path: string) => import(path)
    const { default: React } = await load('/node_modules/.vite/deps/react.js')
    const { default: { createRoot } } = await load('/node_modules/.vite/deps/react-dom_client.js')
    const fiber = await load('/node_modules/.vite/deps/@react-three_fiber.js')
    const THREE = await load('/node_modules/.vite/deps/three.js')
    const { default: Room } = await load('/src/scenes/Room.tsx')
    const { default: PlanGeometry } = await load('/src/components/canvas/2d/PlanGeometry.jsx')
    const { useSceneStore: store } = await load('/src/store/useSceneStore.ts')
    store.setState({ furniture: [], importedModels: [], lighting: { enabled: false, exposure: 1, toneMapping: 'aces', daylightIntensity: 1, daylightColor: '#fff4df' },
      floorPlan: { ...store.getState().floorPlan, rooms: [roomFixture], selectedRoomId: roomFixture.id } })
    document.body.innerHTML = '<div id="plan" style="width:400px;height:300px"></div><div id="stage" style="width:400px;height:300px"></div>'
    const planHost = document.getElementById('plan')!
    const stageHost = document.getElementById('stage')!
    createRoot(planHost).render(React.createElement(PlanGeometry, {
      rooms: [roomFixture], canvasRect: { width: 400, height: 300 }, pixelsPerMeter: 50, view: { x: 2, z: 1, zoom: 1 },
    }))
    createRoot(stageHost).render(React.createElement(fiber.Canvas, { frameloop: 'demand' },
      React.createElement(React.Suspense, { fallback: null }, React.createElement(Room, { room: roomFixture }))))
    window.__materialRender = { THREE, state: () => [...fiber._roots.values()].at(-1)?.store.getState(), store }
  }, roomFixture)
  await expect(page.locator('#plan .plan-room-fill')).toHaveCount(1)
}

test('local PBR catalog is lazy, drives physical UVs, map colourspaces, and 2D polygon pattern', async ({ page }) => {
  const requests: number[] = []
  await mountMaterials(page, requests)
  await expect.poll(() => page.evaluate(() => Boolean(window.__materialRender.state()))).toBe(true)
  // Merely opening the scene must not touch the catalog or any texture.
  expect(requests).toHaveLength(0)

  await page.evaluate(() => window.__materialRender.store.getState().setFloorMaterial({ materialId: 'test-oak', textureScale: 1, textureRotation: 0 }))
  await expect(page.locator('#plan .plan-floor-pattern')).toHaveCount(1)
  await expect.poll(() => page.evaluate(() => {
    const h = window.__materialRender
    let loaded = false
    h.state().scene.traverse((object) => {
      const mesh = object as RuntimeMesh
      if (mesh.isMesh && mesh.geometry.type === 'PlaneGeometry' && mesh.material.map) loaded = true
    })
    return loaded
  })).toBe(true)

  const result = await page.evaluate(() => {
    const h = window.__materialRender
    let floor: RuntimeMesh | null = null
    h.state().scene.traverse((object) => {
      const mesh = object as RuntimeMesh
      if (!floor && mesh.isMesh && mesh.geometry.type === 'PlaneGeometry' && mesh.material.map) floor = mesh
    })
    const mesh = floor!
    const material = mesh.material as Three.MeshStandardMaterial & { normalMap?: Three.Texture; roughnessMap?: Three.Texture; map: Three.Texture }
    const uv = mesh.geometry.attributes.uv
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity
    for (let i = 0; i < uv.count; i++) {
      minU = Math.min(minU, uv.getX(i)); maxU = Math.max(maxU, uv.getX(i))
      minV = Math.min(minV, uv.getY(i)); maxV = Math.max(maxV, uv.getY(i))
    }
    const fill = document.querySelector('#plan .plan-room-fill')!
    const patternFill = document.querySelector('#plan .plan-floor-pattern')!
    const pattern = document.querySelector('#plan pattern')!
    const image = pattern.querySelector('image')!
    return {
      rangeU: maxU - minU, rangeV: maxV - minV,
      mapColorSpace: material.map.colorSpace, roughnessColorSpace: material.roughnessMap!.colorSpace,
      normalColorSpace: material.normalMap!.colorSpace,
      hasAllMaps: Boolean(material.map && material.roughnessMap && material.normalMap),
      roughness: material.roughness, normalScaleY: material.normalScale?.y,
      pointsMatch: patternFill.getAttribute('points') === fill.getAttribute('points'),
      patternWidth: pattern.getAttribute('width'), patternHeight: pattern.getAttribute('height'),
      imageHref: image.getAttribute('href'),
      blockersOff: (() => { let count = 0; h.state().scene.traverse((o) => { if (o.name === 'roof-shadow-blocker') count++ }); return count })(),
    }
  })
  expect(result.rangeU).toBeCloseTo(2, 4)
  expect(result.rangeV).toBeCloseTo(2, 4)
  expect(result.hasAllMaps).toBe(true)
  expect(result.mapColorSpace).toBe('srgb')
  expect(result.roughnessColorSpace).toBe('')
  expect(result.normalColorSpace).toBe('')
  expect(result.pointsMatch).toBe(true)
  expect(Number(result.patternWidth)).toBeCloseTo(100, 3)
  expect(Number(result.patternHeight)).toBeCloseTo(50, 3)
  expect(result.imageHref).toBe('/materials/test/albedo.png')
  expect(result.blockersOff).toBe(0)

  await page.evaluate(() => window.__materialRender.store.getState().setFloorMaterial({ textureScale: 2, textureRotation: 90 }))
  await expect(page.locator('#plan pattern')).toHaveAttribute('patternTransform', /rotate\(90\)/) // patternTransform is an SVG property
  const scaled = await page.evaluate(() => {
    const h = window.__materialRender
    const ranges: number[][] = []
    h.state().scene.traverse((object) => {
      const mesh = object as RuntimeMesh
      if (mesh.isMesh && mesh.geometry.type === 'PlaneGeometry' && mesh.material.map) {
        const uv = mesh.geometry.attributes.uv
        let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity
        for (let i = 0; i < uv.count; i++) {
          minU = Math.min(minU, uv.getX(i)); maxU = Math.max(maxU, uv.getX(i))
          minV = Math.min(minV, uv.getY(i)); maxV = Math.max(maxV, uv.getY(i))
        }
        ranges.push([maxU - minU, maxV - minV])
      }
    })
    return { ranges, blockers: document.querySelector('#plan .plan-floor-pattern')!.getAttribute('points') === document.querySelector('#plan .plan-room-fill')!.getAttribute('points') }
  })
  // Rotation happens in metres before tiling: 4m x 2m on a 2x1 tile at scale 2
  // becomes 0.5m x 2m of UV span on the rotated axes.
  expect(scaled.ranges.every(([u, v]) => Math.abs(u - 0.5) < 1e-4 && Math.abs(v - 2) < 1e-4)).toBe(true)

  await page.evaluate(() => window.__materialRender.store.getState().setLighting({ enabled: true }))
  await expect.poll(() => page.evaluate(() => {
    let blocker = false
    window.__materialRender.state().scene.traverse((object) => {
      const mesh = object as RuntimeMesh
      if (mesh.name === 'roof-shadow-blocker' && mesh.isMesh && mesh.castShadow && mesh.material.colorWrite === false && mesh.material.depthWrite === false) blocker = true
    })
    return blocker
  })).toBe(true)
})

test('concave polygon rooms keep clipped 2D patterns and metre-scaled ShapeGeometry UVs', async ({ page }) => {
  const requests: number[] = []
  const lShape = {
    ...room,
    id: 'l-room',
    width: 4,
    depth: 3,
    vertices: [[0, 0], [4, 0], [4, 1], [2, 1], [2, 3], [0, 3]] as [number, number][],
  }
  await mountMaterials(page, requests, lShape)
  await expect.poll(() => page.evaluate(() => Boolean(window.__materialRender.state()))).toBe(true)
  await page.evaluate(() => window.__materialRender.store.getState().setFloorMaterial({ materialId: 'test-oak', textureScale: 1, textureRotation: 0 }))
  await expect(page.locator('#plan .plan-floor-pattern')).toHaveCount(1)
  await expect.poll(() => page.evaluate(() => {
    let loaded = false
    window.__materialRender.state().scene.traverse((object) => {
      const mesh = object as RuntimeMesh
      if (mesh.isMesh && mesh.geometry.type === 'ShapeGeometry' && mesh.material.map) loaded = true
    })
    return loaded
  })).toBe(true)
  const result = await page.evaluate(() => {
    let floor: RuntimeMesh | null = null
    window.__materialRender.state().scene.traverse((object) => {
      const mesh = object as RuntimeMesh
      if (!floor && mesh.isMesh && mesh.geometry.type === 'ShapeGeometry' && mesh.material.map) floor = mesh
    })
    const uv = floor!.geometry.attributes.uv
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity
    for (let i = 0; i < uv.count; i++) {
      minU = Math.min(minU, uv.getX(i)); maxU = Math.max(maxU, uv.getX(i))
      minV = Math.min(minV, uv.getY(i)); maxV = Math.max(maxV, uv.getY(i))
    }
    return {
      rangeU: maxU - minU, rangeV: maxV - minV,
      pointsMatch: document.querySelector('#plan .plan-floor-pattern')!.getAttribute('points')
        === document.querySelector('#plan .plan-room-fill')!.getAttribute('points'),
      patternWidth: Number(document.querySelector('#plan pattern')!.getAttribute('width')),
      patternHeight: Number(document.querySelector('#plan pattern')!.getAttribute('height')),
    }
  })
  expect(result.rangeU).toBeCloseTo(2, 4)
  expect(result.rangeV).toBeCloseTo(3, 4)
  expect(result.pointsMatch).toBe(true)
  expect(result.patternWidth).toBeCloseTo(100, 3)
  expect(result.patternHeight).toBeCloseTo(50, 3)
})
