import { expect, test, type Page } from '@playwright/test'
import type { RootState } from '@react-three/fiber'
import type { Box3, Mesh } from 'three'
import type { FloorPlanRoom, WallKey } from '../src/store/useSceneStore'
import type { Point2D } from '../src/utils/roomGeometry'

declare global {
  interface Window {
    __openingTest: {
      render: (room: FloorPlanRoom) => void
      THREE: typeof import('three')
      state: () => RootState
    }
  }
}

const rectangle: Point2D[] = [[10, 20], [14, 20], [14, 24], [10, 24]]
const splitRectangle: Point2D[] = [[10, 20], [12, 20], [14, 20], [14, 24], [12, 24], [10, 24]]
const roomFixture = (vertices = rectangle): FloorPlanRoom => ({
  id: 'opening-fixture', name: 'Fixture', x: 10, z: 20, width: 4, depth: 4,
  height: 3, wallThickness: 0.12, type: 'living', color: null, notes: '', vertices,
  doors: [{ id: 'door', wall: 'north', offset: 0, width: 2, height: 2 }],
  windows: [{ id: 'window', wall: 'south', offset: 0, width: 1.5, height: 1, sill: 1 }],
})

test.beforeEach(async ({ page }) => {
  // Keep the fixture independent of app persistence and concurrent shared-tree HMR.
  await page.routeWebSocket('**', (socket) => socket.close())
  await page.route('**/*', (route) => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
    ? route.continue() : route.abort())
  await page.route('**/opening-agent-harness', (route) => route.fulfill({ contentType: 'text/html', body: `
    <html><body><script type="module">
      import RefreshRuntime from '/@react-refresh';
      RefreshRuntime.injectIntoGlobalHook(window);
      window.$RefreshReg$ = () => {};
      window.$RefreshSig$ = () => (type) => type;
      window.__vite_plugin_react_preamble_installed__ = true;
    </script></body></html>` }))
  await page.goto('/opening-agent-harness')
})

async function mountRoom(page: Page, room: ReturnType<typeof roomFixture>) {
  await page.evaluate(async (room) => {
    const load = (path: string) => import(path)
    const { default: React } = await load('/node_modules/.vite/deps/react.js')
    const { default: { createRoot } } = await load('/node_modules/.vite/deps/react-dom_client.js')
    const fiber = await load('/node_modules/.vite/deps/@react-three_fiber.js')
    const THREE = await load('/node_modules/.vite/deps/three.js')
    const { default: Room } = await load('/src/scenes/Room.tsx')
    const { default: PlanGeometry } = await load('/src/components/canvas/2d/PlanGeometry.jsx')
    const { buildPlanSvg } = await load('/src/utils/planExport.js')
    const { useSceneStore } = await load('/src/store/useSceneStore.ts')
    useSceneStore.setState({ furniture: [], importedModels: [],
      walls: Object.fromEntries(['north', 'south', 'east', 'west'].map((wall) => [wall, { visible: true, color: '#aaaaaa' }])),
      floor: { color: '#aaaaaa' }, ceiling: { color: '#aaaaaa' } })
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    const render = (next: typeof room) => {
      root.render(React.createElement(React.Fragment, null,
        React.createElement('div', { id: 'plan' }, React.createElement(PlanGeometry, {
          rooms: [next], canvasRect: { width: 800, height: 600 }, pixelsPerMeter: 50,
          view: { x: 12, z: 22, zoom: 1 },
        })),
        React.createElement('div', { id: 'export', dangerouslySetInnerHTML: { __html: buildPlanSvg({ rooms: [next] }).svg } }),
        React.createElement('div', { style: { width: 400, height: 300 } },
          React.createElement(fiber.Canvas, { frameloop: 'demand' }, React.createElement(React.Suspense, { fallback: null }, React.createElement(Room, { room: next })))),
      ))
    }
    ;window.__openingTest = { render, THREE, state: () => [...fiber._roots.values()].at(-1)?.store.getState() }
    render(room)
  }, room)
  await expect(page.locator('#plan .plan-room-fill')).toHaveCount(1)
  await expect.poll(() => page.evaluate(() => {
    let boxes = 0
    window.__openingTest.state()?.scene.traverse((object) => {
      if (object instanceof window.__openingTest.THREE.Mesh && object.geometry.type === 'BoxGeometry') boxes++
    })
    return boxes
  })).toBeGreaterThan(0)
}

async function readOpeningOutput(page: Page) {
  return page.evaluate(() => {
    const h = window.__openingTest
    const lines = (selector: string, screen: boolean) => [...document.querySelectorAll(selector)].map((line) => {
      const values = ['x1', 'y1', 'x2', 'y2'].map((attr) => Number(line.getAttribute(attr)))
      return screen ? [(values[0] - 400) / 50 + 12, (values[1] - 300) / 50 + 22,
        (values[2] - 400) / 50 + 12, (values[3] - 300) / 50 + 22] : values
    })
    const boxes: Box3[] = []
    h.state().scene.updateMatrixWorld(true)
    h.state().scene.traverse((object) => {
      if (object instanceof h.THREE.Mesh && object.geometry.type === 'BoxGeometry') boxes.push(new h.THREE.Box3().setFromObject(object))
    })
    // Independently union actual mesh intersections along the wall's mid-plane.
    const gap = (z: number, y: number) => {
      const intervals = boxes.filter((box) => box.min.z < z && box.max.z > z && box.min.y < y && box.max.y > y)
        .map((box) => [Math.max(10.25, box.min.x), Math.min(13.75, box.max.x)])
        .filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0])
      let cursor = 10.25
      const gaps: number[][] = []
      for (const [a, b] of intervals) { if (a > cursor + 1e-5) gaps.push([cursor, a]); cursor = Math.max(cursor, b) }
      if (cursor < 13.75 - 1e-5) gaps.push([cursor, 13.75])
      return gaps
    }
    const cutoutArea = (z: number) => {
      const onWall = boxes.filter((box) => box.min.z < z && box.max.z > z)
      const levels = [...new Set([0, 3, ...onWall.flatMap((box) => [Math.max(0, box.min.y), Math.min(3, box.max.y)])])].sort((a, b) => a - b)
      return levels.slice(1).reduce((area, top, index) => {
        const bottom = levels[index]
        const width = gap(z, (bottom + top) / 2).reduce((total, [a, b]) => total + b - a, 0)
        return area + width * (top - bottom)
      }, 0)
    }
    let glassCount = 0
    h.state().scene.traverse((object) => {
      if (object instanceof h.THREE.Mesh && !Array.isArray(object.material) && object.material.opacity === 0.32) glassCount++
    })
    return { planDoors: lines('#plan .plan-door .plan-opening', true), planWindows: lines('#plan .plan-window .plan-opening', true),
      exportDoors: lines('#export .plan-export-door > line:first-child', false), exportWindows: lines('#export .plan-export-window > line:first-child', false),
      doorGap: gap(20.064, 1), windowGap: gap(23.936, 1.5), glassCount,
      doorArea: cutoutArea(20.064), windowArea: cutoutArea(23.936),
      swings: document.querySelectorAll('#plan .plan-door-swing').length }
  })
}

function expectOpenings(result: Awaited<ReturnType<typeof readOpeningOutput>>) {
  for (const lines of [result.planDoors, result.exportDoors]) expect.soft(lines).toEqual([[11, 20, 13, 20]])
  for (const lines of [result.planWindows, result.exportWindows]) expect.soft(lines).toEqual([[11.25, 24, 12.75, 24]])
  expect.soft(result.doorGap).toHaveLength(1)
  expect.soft(result.doorGap[0]?.[0]).toBeCloseTo(11, 5)
  expect.soft(result.doorGap[0]?.[1]).toBeCloseTo(13, 5)
  expect.soft(result.windowGap).toHaveLength(1)
  expect.soft(result.windowGap[0]?.[0]).toBeCloseTo(11.25, 5)
  expect.soft(result.windowGap[0]?.[1]).toBeCloseTo(12.75, 5)
  expect.soft(result.doorArea).toBeCloseTo(4, 5)
  expect.soft(result.windowArea).toBeCloseTo(1.5, 5)
  expect.soft(result.glassCount).toBe(1)
  expect.soft(result.swings).toBe(1)
}

test('nonorigin polygon cardinal openings stay on the physical bounding wall', async ({ page }) => {
  await mountRoom(page, roomFixture([[10, 20], [14, 20], [14, 23], [13, 24], [10, 24]]))
  expectOpenings(await readOpeningOutput(page))
})

test('inserting collinear midpoints preserves full door and window cutouts in DOM, export and scene', async ({ page }) => {
  await mountRoom(page, roomFixture())
  expectOpenings(await readOpeningOutput(page))
  await page.evaluate((room) => window.__openingTest.render(room), roomFixture(splitRectangle))
  await expect(page.locator('#plan .plan-room-fill')).toHaveAttribute('points', /400,200/)
  expectOpenings(await readOpeningOutput(page))
})

test('concave export uses the six source vertices, keeps metrics and escapes user strings', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/utils/planExport.js'
    const { buildPlanSvg } = await import(path)
    const name = '<script>& "Room" \'A\''
    const room = { id: 'L', name, x: 0, z: 0, width: 4, depth: 4, wallThickness: 0.12,
      vertices: [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]], doors: [], windows: [] }
    const plan = buildPlanSvg({ rooms: [room], projectName: name, furniture: [{ roomId: 'L', type: '<img>&"\'',
      position: [0, 0.5, 0], scale: [1, 1, 1], rotation: [0, 0, 0] }] })
    const xml = new DOMParser().parseFromString(plan.svg, 'image/svg+xml')
    const points = xml.querySelector('.plan-export-room > polygon')?.getAttribute('points') ?? ''
    const vertices = points.trim().split(/\s+/).filter(Boolean).map((p) => p.split(',').map(Number))
    const outlineArea = Math.abs(vertices.reduce((sum, [x, z], i) => {
      const next = vertices[(i + 1) % vertices.length]; return sum + x * next[1] - next[0] * z
    }, 0)) / 2
    return { points, outlineArea, area: plan.area, perimeter: plan.perimeter, xmlErrors: xml.querySelectorAll('parsererror').length,
      unsafeNodes: xml.querySelectorAll('script, img').length, label: xml.querySelector('.plan-export-room > text')?.textContent,
      title: xml.querySelector('title')?.textContent, text: xml.documentElement.textContent }
  })
  expect.soft(result.points).toBe('0,0 4,0 4,2 2,2 2,4 0,4')
  expect.soft(result.outlineArea).toBe(12)
  expect(result.area).toBe(12)
  expect(result.perimeter).toBe(16)
  expect(result.xmlErrors).toBe(0)
  expect(result.unsafeNodes).toBe(0)
  expect(result.label).toBe('<script>& "Room" \'A\'')
  expect(result.title).toBe('<script>& "Room" \'A\' — 2D floor plan')
  expect(result.text).toContain('12.0 m²')
  expect(result.text).toContain('<img>&"\'')
})

test('cardinal openings choose the extreme matching plane and clip to its real extent', async ({ page }) => {
  await mountRoom(page, roomFixture([[12, 22], [14, 22], [14, 24], [10, 24], [10, 20], [12, 20]]))
  const result = await readOpeningOutput(page)
  expect.soft(result.planDoors).toEqual([[11, 20, 12, 20]])
  expect.soft(result.exportDoors).toEqual([[11, 20, 12, 20]])
})

test('explicit diagonal edge opening is bounded to that edge instead of its cardinal wall', async ({ page }) => {
  const room: FloorPlanRoom = { ...roomFixture([[10, 20], [14, 20], [14, 24]]), windows: [],
    doors: [{ id: 'diagonal', wall: 'north', edgeIndex: 2, offset: 2 * Math.SQRT2, width: 2 * Math.SQRT2, height: 2 }] }
  await mountRoom(page, room)
  const result = await readOpeningOutput(page)
  for (const lines of [result.planDoors, result.exportDoors]) {
    expect.soft(lines).toHaveLength(1)
    for (let i = 0; i < 4; i++) expect.soft(lines[0]?.[i]).toBeCloseTo([11, 21, 10, 20][i], 5)
  }
})

test('PNG download leaves the concave notch as paper instead of filling a bounding rectangle', async ({ page }) => {
  const downloaded = page.waitForEvent('download')
  await page.evaluate(async () => {
    const path = '/src/utils/planExport.js'
    const { buildPlanSvg, downloadPlanPng } = await import(path)
    const plan = buildPlanSvg({ rooms: [{ id: 'L', name: 'L', x: 0, z: 0, width: 4, depth: 4,
      vertices: [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]], doors: [], windows: [] }] })
    await downloadPlanPng(plan)
  })
  const download = await downloaded
  const stream = await download.createReadStream()
  const chunks: Uint8Array[] = []
  for await (const chunk of stream) chunks.push(chunk as Uint8Array)
  const image = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0))
  let offset = 0
  for (const chunk of chunks) { image.set(chunk, offset); offset += chunk.length }
  expect([...image.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
  const pixels = await page.evaluate(async (bytes) => {
    const image = new Image()
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width; canvas.height = image.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    URL.revokeObjectURL(url)
    const sample = (x: number, z: number) => [...ctx.getImageData(Math.round(x / 12 * image.width), Math.round(z / 8.15 * image.height), 1, 1).data]
    return { notch: sample(7, 4.2), inside: sample(4.8, 4.2) }
  }, [...image])
  expect(pixels.notch).toEqual([251, 248, 241, 255])
  expect(pixels.inside).not.toEqual(pixels.notch)
})

test('shared segments preserve width on every cardinal side, winding and coordinate space', async ({ page }) => {
  const result = await page.evaluate(async (vertices) => {
    const path = '/src/utils/roomOpenings.ts'
    const { getOpeningGeometry } = await import(path) as typeof import('../src/utils/roomOpenings')
    const cases: { wall: WallKey; width: number; widths: number[]; runs: number; runWidth: number }[] = []
    const sides: WallKey[] = ['north', 'south', 'east', 'west']
    for (const wall of sides) {
      for (const polygon of [vertices, [...vertices].reverse(), vertices.map(([x, z]): Point2D => [x - 12, z - 22])]) {
        const geometry = getOpeningGeometry({ wall, offset: 0, width: 2 }, polygon)
        cases.push({ wall, width: geometry.segments.reduce((sum, s) => sum + s.width, 0),
          widths: geometry.segments.map((s) => s.width), runs: geometry.runs.length, runWidth: geometry.runs[0]?.width })
      }
    }
    const diagonal = getOpeningGeometry({ wall: 'north', edgeIndex: 2, offset: 0, width: Math.SQRT2 }, [[10, 20], [14, 20], [14, 24]])
    const invalid = [-1, 3, 1.5].map((edgeIndex) => getOpeningGeometry({ wall: 'north', edgeIndex, offset: 0, width: 1 }, [[0, 0], [4, 0], [4, 4]]).segments.length)
    const absent = getOpeningGeometry({ wall: 'north', offset: 100, width: 1 }, vertices).segments.length
    const separated = getOpeningGeometry({ wall: 'north', offset: 0, width: 4 },
      [[10, 20], [11, 20], [11, 22], [13, 22], [13, 20], [14, 20], [14, 24], [10, 24]])
    return { cases, invalid, absent, diagonal: diagonal.runs.map((run) => [run.start, run.end]),
      separated: separated.runs.map((run) => [run.start, run.end]) }
  }, [[10, 20], [12, 20], [14, 20], [14, 22], [14, 24], [12, 24], [10, 24], [10, 22]] as Point2D[])
  for (const value of result.cases) {
    expect(value.width, value.wall).toBe(2)
    expect(value.widths, value.wall).toEqual([1, 1])
    expect(value.runs, value.wall).toBe(1)
    expect(value.runWidth, value.wall).toBe(2)
  }
  expect(result.diagonal).toEqual([[[12.5, 22.5], [11.5, 21.5]]])
  expect(result.invalid).toEqual([0, 0, 0])
  expect(result.absent).toBe(0)
  expect(result.separated).toEqual([[[10, 20], [11, 20]], [[13, 20], [14, 20]]])
})

test('explicit edge-index openings work on rectangles without cardinal reinterpretation', async ({ page }) => {
  await mountRoom(page, { ...roomFixture(), windows: [], doors: [
    { id: 'east', wall: 'north', edgeIndex: 1, offset: 0.5, width: 2, height: 2 },
  ] })
  const result = await readOpeningOutput(page)
  expect(result.planDoors).toEqual([[14, 21.5, 14, 23.5]])
  expect(result.exportDoors).toEqual([[14, 21.5, 14, 23.5]])
  const hit = await page.evaluate(() => {
    const { THREE, state } = window.__openingTest
    const boxes: Mesh[] = []
    state().scene.updateMatrixWorld(true)
    state().scene.traverse((object) => {
      if (object instanceof THREE.Mesh && object.geometry.type === 'BoxGeometry') boxes.push(object)
    })
    return [21, 22, 23, 23.7].map((z) => new THREE.Raycaster(new THREE.Vector3(15, 1, z), new THREE.Vector3(-1, 0, 0), 0, 2).intersectObjects(boxes).length > 0)
  })
  expect(hit).toEqual([true, false, false, true])
})

test('export furniture yaw matches Three positive Y rotation', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const load = (path: string) => import(path)
    const { buildPlanSvg } = await load('/src/utils/planExport.js')
    const THREE = await load('/node_modules/.vite/deps/three.js')
    const room = { id: 'r', name: 'Room', x: 10, z: 20, width: 4, depth: 4, doors: [], windows: [] }
    document.body.innerHTML = buildPlanSvg({ rooms: [room], furniture: [{ roomId: 'r', type: 'table',
      position: [0.2, 0.5, -0.4], scale: [2, 1, 0.8], rotation: [0, Math.PI / 6, 0] }] }).svg
    const group = document.querySelector('.plan-export-furniture') as unknown as SVGGElement
    const matrix = group.transform.baseVal.consolidate()!.matrix
    const actual = new DOMPoint(1, 0.4).matrixTransform(matrix)
    const expected = new THREE.Vector3(1, 0, 0.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 6)
    return { actual: [actual.x, actual.y], expected: [expected.x + 12.2, expected.z + 21.6] }
  })
  expect(result.actual[0]).toBeCloseTo(result.expected[0], 5)
  expect(result.actual[1]).toBeCloseTo(result.expected[1], 5)
})
