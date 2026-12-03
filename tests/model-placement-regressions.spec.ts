import { expect, test, type Page } from '@playwright/test'
import type * as Three from 'three'
import type { RootState } from '@react-three/fiber'

// WebGL placement checks render real frames through SwiftShader; the slowest
// take close to Playwright's 30 s default, so give the file the same headroom
// as the other 3D suites.
test.describe.configure({ timeout: 90_000 })

type ModelItem = { id: string; type?: string; url?: string; scale?: number[] }
type RuntimeMesh = Three.Mesh & {
  __r3f?: { handlers: {
    onPointerMove: (event: { point: Three.Vector3 }) => void
    onPointerDown: (event: { stopPropagation: () => void }) => void
  } }
}

declare global {
  interface Window {
    __modelTest: {
      THREE: typeof Three
      root: import('react-dom/client').Root
      render: (items: ModelItem[]) => void
      state: () => RootState
      store: typeof import('../src/store/useSceneStore').useSceneStore
      floor: () => RuntimeMesh
      ghost: () => Three.Mesh
      disposals: number
      resourceCount: number
      oldGeometry: Three.BufferGeometry
    }
  }
}

// Exercise the real R3F components in a local-only harness, without project/API writes.
async function mountModels(page: Page, placement = false) {
  await page.route('**/model-agent-harness', (route) => route.fulfill({ contentType: 'text/html', body: `
    <html><head><style>.editor-canvas-stage { width: 100%; height: 100%; }</style></head><body><script type="module">
      import RefreshRuntime from '/@react-refresh';
      RefreshRuntime.injectIntoGlobalHook(window);
      window.$RefreshReg$ = () => {};
      window.$RefreshSig$ = () => (type) => type;
      window.__vite_plugin_react_preamble_installed__ = true;
    </script></body></html>` }))
  await page.goto('/model-agent-harness')
  await page.evaluate(async (placement) => {
    const load = (path: string) => import(path)
    const { default: React } = await load('/node_modules/.vite/deps/react.js')
    const { default: { createRoot } } = await load('/node_modules/.vite/deps/react-dom_client.js')
    const fiber = await load('/node_modules/.vite/deps/@react-three_fiber.js')
    const THREE = await load('/node_modules/.vite/deps/three.js')
    const { default: FurnitureModel } = await load('/src/components/canvas/3d/FurnitureModels.jsx')
    const { default: ImportedModel } = await load('/src/components/canvas/3d/ImportedModel.jsx')
    const canvasSource = placement ? await (await fetch('/src/components/canvas/Canvas3D.jsx')).text() : ''
    const storeUrl = canvasSource.match(/from ["']([^"']+useSceneStore[^"']+)["']/)?.[1]
    const store = storeUrl ? (await load(storeUrl)).useSceneStore : null
    const host = document.createElement('div')
    host.style.cssText = 'position:fixed;inset:0;z-index:9999;background:white'
    document.body.append(host)
    const root = createRoot(host)
    const room = { id: 'test-room', name: 'Test', x: 8, z: 5, width: 6, depth: 6, height: 3,
      wallThickness: 0.12, doors: [], windows: [], type: 'living', color: null, notes: '' }
    store?.setState({ furniture: [], importedModels: [], furniturePlacement: null,
      floorPlan: { ...store.getState().floorPlan, rooms: [room], selectedRoomId: room.id } })
    const render = (items: ModelItem[]) => {
      root.render(React.createElement(fiber.Canvas, { frameloop: 'demand' },
        ...items.map((item) => React.createElement('group', { key: item.id, name: item.id, scale: item.scale ?? [2, 1.5, 0.75] },
          item.url !== undefined ? React.createElement(ImportedModel, { url: item.url }) :
            React.createElement(FurnitureModel, { type: item.type }))),
      ))
    }
    const state = () => [...fiber._roots.values()].at(-1)?.store.getState()
    const floor = () => {
      let found: RuntimeMesh | undefined
      state().scene.traverse((object: RuntimeMesh) => {
        if (typeof object.__r3f?.handlers.onPointerMove === 'function' && typeof object.__r3f?.handlers.onPointerDown === 'function') found = object
      })
      return found
    }
    const ghost = () => {
      let found: RuntimeMesh | undefined
      state().scene.traverse((object: RuntimeMesh) => {
        if (object.isMesh && object.renderOrder === 2 && (object.material as Three.MeshStandardMaterial).wireframe) found = object
      })
      return found
    }
    ;window.__modelTest = { THREE, root, render, state, store, floor, ghost } as unknown as Window['__modelTest']
    if (placement) {
      const { default: Canvas3D } = await load('/src/components/canvas/Canvas3D.jsx')
      root.render(React.createElement(Canvas3D, { cameraMode: 'top',
        preset: { position: [0, 12, 0.01], target: [0, 0, 0], fov: 45 } }))
    } else render([])
  }, placement)
  await expect.poll(() => page.evaluate(() => Boolean(window.__modelTest.state()?.scene))).toBe(true)
  if (placement) await expect(page.locator('[data-renderer-ready="true"]')).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  // Other agents edit the shared tree: HMR must not reload the isolated fixture.
  await page.routeWebSocket('**', (socket) => socket.close())
  await page.addInitScript(() => localStorage.setItem('roometry_guest_mode', 'true'))
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    return ['127.0.0.1', 'localhost'].includes(url.hostname) ? route.continue() : route.abort()
  })
})

test('rejects malformed or externally backed GLBs before invoking GLTFLoader', async ({ page }) => {
  await page.goto('/')
  const results = await page.evaluate(async () => {
    const load = (path: string) => import(path)
    const models = await load('/src/utils/glbModels.js')
    const source = await (await fetch('/src/utils/glbModels.js')).text()
    const loaderUrl = source.match(/from ["']([^"']+GLTFLoader[^"']+)["']/)?.[1]
    if (!loaderUrl) throw new Error('Cannot locate the Vite loader module')
    const { GLTFLoader } = await load(loaderUrl)
    const make = (json: object, binLength = 0) => {
      const text = new TextEncoder().encode(JSON.stringify(json))
      const jsonLength = Math.ceil(text.length / 4) * 4
      const bytes = new Uint8Array(20 + jsonLength + (binLength ? 8 + binLength : 0))
      const view = new DataView(bytes.buffer)
      view.setUint32(0, 0x46546c67, true)
      view.setUint32(4, 2, true)
      view.setUint32(8, bytes.length, true)
      view.setUint32(12, jsonLength, true)
      view.setUint32(16, 0x4e4f534a, true)
      bytes.fill(32, 20, 20 + jsonLength)
      bytes.set(text, 20)
      if (binLength) {
        view.setUint32(20 + jsonLength, binLength, true)
        view.setUint32(24 + jsonLength, 0x004e4942, true)
      }
      return bytes.buffer
    }
    const base = { asset: { version: '2.0' }, scenes: [{ nodes: [] }], scene: 0 }
    const cases: [string, ArrayBuffer][] = [
      ['renamed JSON', new TextEncoder().encode(JSON.stringify(base)).buffer],
      ['external buffer', make({ ...base, buffers: [{ uri: 'https://model.invalid/mesh.bin', byteLength: 4 }] })],
      ['relative buffer', make({ ...base, buffers: [{ uri: '/mesh.bin', byteLength: 4 }] })],
      ['external image', make({ ...base, images: [{ uri: 'https://model.invalid/texture.png' }] })],
      ['unsafe image MIME', make({ ...base, images: [{ uri: 'data:image/svg+xml;base64,PHN2Zy8+' }] })],
      ['oversized buffer', make({ ...base, buffers: [{ byteLength: models.MAX_MODEL_BYTES + 1 }] }, 4)],
      ['truncated buffer', make({ ...base, buffers: [{ byteLength: 8 }] }, 4)],
      ['out of bounds view', make({ ...base, buffers: [{ byteLength: 4 }], bufferViews: [{ buffer: 0, byteOffset: 4, byteLength: 4 }] }, 4)],
      ['oversized accessor', make({ ...base, accessors: [{ componentType: 5126, type: 'VEC3', count: 100000000 }] })],
      ['oversized valid container', make(base, 8 * models.MAX_MODEL_BYTES)],
    ]
    for (const [name, offset, value] of [
      ['bad magic', 0, 0], ['bad version', 4, 1], ['declared length mismatch', 8, 999999],
      ['truncated chunk', 12, 999999], ['wrong first chunk', 16, 0x004e4942],
    ] as [string, number, number][]) {
      const buffer = make(base)
      new DataView(buffer).setUint32(offset, value, true)
      cases.push([name, buffer])
    }
    const malformed = make(base)
    new Uint8Array(malformed)[20] = 0xff
    cases.push(['invalid JSON', malformed])
    const original = GLTFLoader.prototype.parse
    let calls = 0
    // A parser spy is necessary here: hostile fixtures must never perform resource I/O.
    GLTFLoader.prototype.parse = (_bytes: unknown, _path: unknown, resolve: (value: object) => void) => {
      calls += 1
      resolve({})
    }
    try {
      const outcomes: { name: string; rejected: boolean; parserCalls: number }[] = []
      for (const [name, buffer] of cases) {
        const before = calls
        let rejected = false
        try { await models.parseGlb(buffer) } catch { rejected = true }
        outcomes.push({ name, rejected, parserCalls: calls - before })
      }
      return outcomes
    } finally { GLTFLoader.prototype.parse = original }
  })
  for (const result of results) {
    expect.soft(result.rejected, result.name).toBe(true)
    expect.soft(result.parserCalls, result.name).toBe(0)
  }
})

test('all built-in meshes have centered unit bounds before the placement scale', async ({ page }) => {
  await mountModels(page)
  const types = ['sofa', 'chair', 'table', 'bed', 'desk', 'cabinet', 'wardrobe', 'coffeeTable', 'floorLamp', 'bookshelf']
  await page.evaluate((types) => window.__modelTest.render(types.map((type) => ({ id: type, type }))), types)
  await expect.poll(() => page.evaluate(() => window.__modelTest.state().scene.children.length)).toBe(10)
  const bounds = await page.evaluate((types) => {
    const { state, THREE } = window.__modelTest
    return types.map((type) => {
      const box = new THREE.Box3().setFromObject(state().scene.getObjectByName(type)!, true)
      return { type, size: box.getSize(new THREE.Vector3()).toArray(), center: box.getCenter(new THREE.Vector3()).toArray() }
    })
  }, types)
  for (const box of bounds) {
    for (let axis = 0; axis < 3; axis++) {
      expect.soft(box.size[axis], `${box.type} size ${axis}`).toBeCloseTo([2, 1.5, 0.75][axis], 5)
      expect.soft(box.center[axis], `${box.type} center ${axis}`).toBeCloseTo(0, 5)
    }
  }
})

test('imported meshes match each placement dimension and release only unused resources', async ({ page }) => {
  await mountModels(page)
  await page.evaluate(() => window.__modelTest.render([
    { id: 'first', url: '/models/sample-chair.glb' }, { id: 'second', url: '/models/sample-chair.glb' },
  ]))
  const loaded = () => page.evaluate(() => {
    const { state } = window.__modelTest
    return ['first', 'second'].every((name) => state().scene.getObjectByName(name)?.getObjectByName('imported-model')?.userData.loaded)
  })
  await expect.poll(loaded).toBe(true)
  const result = await page.evaluate(() => {
    const h = window.__modelTest
    const first = h.state().scene.getObjectByName('first')
    const second = h.state().scene.getObjectByName('second')
    const box = new h.THREE.Box3().setFromObject(first!, true)
    const meshes: Three.Mesh[] = []
    first!.traverse((object: RuntimeMesh) => { if (object.isMesh) meshes.push(object) })
    h.disposals = 0
    const resources = new Set(meshes.flatMap((mesh) => [mesh.geometry, ...[mesh.material].flat()]))
    resources.forEach((resource: Three.BufferGeometry | Three.Material) => resource.addEventListener('dispose', () => { h.disposals++ }))
    h.oldGeometry = meshes[0]!.geometry
    h.resourceCount = resources.size
    const secondMeshes: Three.Mesh[] = []
    second!.traverse((object: RuntimeMesh) => { if (object.isMesh) secondMeshes.push(object) })
    return { size: box.getSize(new h.THREE.Vector3()).toArray(), center: box.getCenter(new h.THREE.Vector3()).toArray(),
      separateObjects: meshes[0] !== secondMeshes[0] }
  })
  for (let axis = 0; axis < 3; axis++) {
    expect.soft(result.size[axis]).toBeCloseTo([2, 1.5, 0.75][axis], 5)
    expect.soft(result.center[axis]).toBeCloseTo(0, 5)
  }
  expect(result.separateObjects).toBe(true)
  await page.evaluate(() => window.__modelTest.render([{ id: 'second', url: '/models/sample-chair.glb' }]))
  await expect.poll(() => page.evaluate(() => Boolean(window.__modelTest.state().scene.getObjectByName('first')))).toBe(false)
  expect(await page.evaluate(() => window.__modelTest.disposals)).toBe(0)
  await page.evaluate(() => window.__modelTest.render([]))
  await expect.poll(() => page.evaluate(() => {
    const h = window.__modelTest
    return h.disposals === h.resourceCount
  })).toBe(true)
  await page.evaluate(() => window.__modelTest.render([{ id: 'again', url: '/models/sample-chair.glb' }]))
  await expect.poll(() => page.evaluate(() => window.__modelTest.state().scene.getObjectByName('again')?.getObjectByName('imported-model')?.userData.loaded)).toBe(true)
  expect(await page.evaluate(() => {
    const h = window.__modelTest
    let reused = false
    h.state().scene.getObjectByName('again')!.traverse((object: RuntimeMesh) => { if (object.geometry === h.oldGeometry) reused = true })
    return reused
  })).toBe(false)
})

test('rotated imported geometry uses actual vertex bounds rather than a rotated bounding box', async ({ page }) => {
  await mountModels(page)
  await page.evaluate(() => {
    const positions = new Float32Array([0, 0, 0, 2, 0, 0, 0, 1, 1])
    const uri = `data:application/octet-stream;base64,${btoa(String.fromCharCode(...new Uint8Array(positions.buffer)))}`
    const json = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, rotation: [0, Math.sin(Math.PI / 8), 0, Math.cos(Math.PI / 8)] }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      buffers: [{ uri, byteLength: positions.byteLength }],
      bufferViews: [{ buffer: 0, byteLength: positions.byteLength }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [2, 1, 1] }] })
    const length = Math.ceil(json.length / 4) * 4
    const bytes = new Uint8Array(20 + length)
    const header = new DataView(bytes.buffer)
    header.setUint32(0, 0x46546c67, true)
    header.setUint32(4, 2, true)
    header.setUint32(8, bytes.length, true)
    header.setUint32(12, length, true)
    header.setUint32(16, 0x4e4f534a, true)
    bytes.fill(32, 20)
    bytes.set(new TextEncoder().encode(json), 20)
    window.__modelTest.render([{ id: 'triangle', url: `data:model/gltf-binary;base64,${btoa(String.fromCharCode(...bytes))}` }])
  })
  await expect.poll(() => page.evaluate(() => window.__modelTest.state().scene.getObjectByName('triangle')?.getObjectByName('imported-model')?.userData.loaded)).toBe(true)
  const bounds = await page.evaluate(() => {
    const h = window.__modelTest
    const box = new h.THREE.Box3().setFromObject(h.state().scene.getObjectByName('triangle')!, true)
    return { size: box.getSize(new h.THREE.Vector3()).toArray(), center: box.getCenter(new h.THREE.Vector3()).toArray() }
  })
  for (let axis = 0; axis < 3; axis++) {
    expect.soft(bounds.size[axis]).toBeCloseTo([2, 1.5, 0.75][axis], 5)
    expect.soft(bounds.center[axis]).toBeCloseTo(0, 5)
  }
})

async function preview(page: Page, scale: [number, number, number], rotationY: number, point: number[]) {
  await page.evaluate(({ scale, rotationY }) => {
    const { store } = window.__modelTest
    store.getState().setFurniturePlacement({ type: 'sofa', roomId: 'test-room', scale, rotationY, snapToGrid: false })
  }, { scale, rotationY })
  await expect(page.locator('.placement-hud')).toBeVisible()
  await page.evaluate((point) => {
    const h = window.__modelTest
    h.floor().__r3f!.handlers.onPointerMove({ point: new h.THREE.Vector3(point[0], 0, point[1]) })
  }, point)
  await expect.poll(() => page.evaluate(() => Boolean(window.__modelTest.ghost()))).toBe(true)
}

test('rotated rectangular placement stays inside and ghost matches the nonorigin room placement', async ({ page }) => {
  await mountModels(page, true)
  await preview(page, [4, 1, 1], Math.PI / 2, [0, 2.8])
  const before = await page.evaluate(() => {
    const h = window.__modelTest
    const ghost = h.ghost()
    const box = new h.THREE.Box3().setFromObject(ghost, true)
    return { min: box.min.toArray(), max: box.max.toArray(), center: box.getCenter(new h.THREE.Vector3()).toArray() }
  })
  expect.soft(before.min[0]).toBeGreaterThanOrEqual(-3.00001)
  expect.soft(before.min[2]).toBeGreaterThanOrEqual(-3.00001)
  expect.soft(before.max[0]).toBeLessThanOrEqual(3.00001)
  expect.soft(before.max[2]).toBeLessThanOrEqual(3.00001)
  await page.evaluate(() => {
    const h = window.__modelTest
    h.floor().__r3f!.handlers.onPointerDown({ stopPropagation() {} })
  })
  const placed = await page.evaluate(() => window.__modelTest.store.getState().furniture.at(-1))
  expect(placed).toBeTruthy()
  for (let axis = 0; axis < 3; axis++) expect(before.center[axis]).toBeCloseTo(placed!.position[axis], 5)
})

test('impossible concave footprints are blocked and never committed', async ({ page }) => {
  await mountModels(page, true)
  await page.evaluate(() => {
    const { store } = window.__modelTest
    const floorPlan = store.getState().floorPlan
    const room = { ...floorPlan.rooms[0], vertices: [[8, 5], [14, 5], [14, 6], [9, 6], [9, 11], [8, 11]] as [number, number][] }
    store.setState({ floorPlan: { ...floorPlan, rooms: [room] } })
  })
  await preview(page, [2, 1, 2], 0.4, [-2.5, -2.5])
  await expect(page.locator('.placement-hud-warning')).toBeVisible()
  await page.evaluate(() => {
    const h = window.__modelTest
    h.floor().__r3f!.handlers.onPointerDown({ stopPropagation() {} })
  })
  expect(await page.evaluate(() => window.__modelTest.store.getState().furniture)).toHaveLength(0)
})

test('rotated collision checks use the same footprint as the visible mesh', async ({ page }) => {
  await mountModels(page, true)
  await page.evaluate(() => {
    const { store } = window.__modelTest
    store.setState({ furniture: [{ id: 'obstacle', type: 'chair', roomId: 'test-room',
      position: [0, 0.5, 1.8], rotation: [0, 0, 0], scale: [1, 1, 1] }] })
  })
  await preview(page, [4, 1, 1], Math.PI / 2, [0, 0])
  await expect(page.locator('.placement-hud-warning')).toBeVisible()
  await page.evaluate(() => {
    const { store } = window.__modelTest
    store.setState({ furniture: [{ ...store.getState().furniture[0], position: [1.4, 0.5, 0] }] })
  })
  await expect(page.locator('.placement-hud-warning')).toHaveCount(0)
})

test('moving an existing item replaces the active template dimensions before validation', async ({ page }) => {
  await mountModels(page, true)
  await page.evaluate(() => {
    const { store } = window.__modelTest
    store.setState({ furniture: [{ id: 'wide-sofa', type: 'sofa', roomId: 'test-room',
      position: [0, 0.5, 0], rotation: [0, Math.PI / 2, 0], scale: [4, 1, 1] }] })
  })
  await preview(page, [1, 1, 1], 0, [2, 2])
  await page.evaluate(() => {
    const h = window.__modelTest
    h.state().scene.traverse((object: RuntimeMesh) => {
      if (object.__r3f?.handlers.onPointerDown && !object.__r3f.handlers.onPointerMove && object.scale.x === 4) {
        object.__r3f!.handlers.onPointerDown({ stopPropagation() {} })
      }
    })
  })
  await expect.poll(() => page.evaluate(() => window.__modelTest.ghost().scale.toArray())).toEqual([4, 1, 1])
  await page.evaluate(() => {
    const h = window.__modelTest
    h.floor().__r3f!.handlers.onPointerMove({ point: new h.THREE.Vector3(0, 0, 2.8) })
  })
  await expect.poll(() => page.evaluate(() => window.__modelTest.ghost().position.z)).toBeLessThanOrEqual(1.00001)
  await page.evaluate(() => window.__modelTest.floor().__r3f!.handlers.onPointerDown({ stopPropagation() {} }))
  const moved = await page.evaluate(() => window.__modelTest.store.getState().furniture[0])
  expect(moved.position[2]).toBeLessThanOrEqual(1.00001)
  expect(moved.rotation[1]).toBeCloseTo(Math.PI / 2, 5)
})

test('rotation without another pointer move revalidates a previously valid ghost before commit', async ({ page }) => {
  await mountModels(page, true)
  await preview(page, [4, 1, 1], 0, [0, 2])
  await page.evaluate(() => {
    const { store } = window.__modelTest
    store.getState().setFurniturePlacement({ ...store.getState().furniturePlacement!, rotationY: Math.PI / 2 })
  })
  await expect(page.locator('.placement-hud-warning')).toBeVisible()
  await page.evaluate(() => {
    const h = window.__modelTest
    h.floor().__r3f!.handlers.onPointerDown({ stopPropagation() {} })
  })
  expect(await page.evaluate(() => window.__modelTest.store.getState().furniture)).toHaveLength(0)
})
