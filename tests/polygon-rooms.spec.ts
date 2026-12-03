import { expect, test } from '@playwright/test'

const L_SHAPE = [
  [0, 0],
  [6, 0],
  [6, 3],
  [3, 3],
  [3, 6],
  [0, 6],
] as const

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('measures concave polygons and tests points against their real outline', async ({ page }) => {
  const result = await page.evaluate(async (vertices) => {
    const geometryPath = '/src/utils/roomGeometry.ts'
    const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
    const polygon = vertices.map(([x, z]) => [x, z] as [number, number])

    return {
      area: geometry.getPolygonArea(polygon),
      perimeter: geometry.getPolygonPerimeter(polygon),
      bounds: geometry.getPolygonBounds(polygon),
      insideCorner: geometry.isPointInPolygon(1, 1, polygon),
      insideNotch: geometry.isPointInPolygon(5, 5, polygon),
      onBoundary: geometry.isPointInPolygon(3, 3, polygon),
      simple: geometry.isSimplePolygon(polygon),
      bowtie: geometry.isSimplePolygon([
        [0, 0],
        [4, 4],
        [4, 0],
        [0, 4],
      ]),
    }
  }, L_SHAPE)

  expect(result.area).toBeCloseTo(27, 6)
  expect(result.perimeter).toBeCloseTo(24, 6)
  expect(result.bounds).toMatchObject({ x: 0, z: 0, width: 6, depth: 6 })
  expect(result.insideCorner).toBe(true)
  expect(result.insideNotch).toBe(false)
  expect(result.onBoundary).toBe(true)
  expect(result.simple).toBe(true)
  expect(result.bowtie).toBe(false)
})

test('removes duplicate and collinear vertices and detects rotated footprints', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const geometryPath = '/src/utils/roomGeometry.ts'
    const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
    const square = [
      [0, 0],
      [2, 0],
      [4, 0],
      [4, 0],
      [4, 4],
      [0, 4],
      [0, 0],
    ] as [number, number][]
    const normalized = geometry.simplifyPolygon(square, 0.001)
    const split = geometry.normalizePolygon([
      [0, 0],
      [2, 0],
      [4, 0],
      [4, 4],
      [0, 4],
    ])
    const rect = (x: number, z: number, width: number, depth: number) => [
      [x, z],
      [x + width, z],
      [x + width, z + depth],
      [x, z + depth],
    ] as [number, number][]

    return {
      normalized,
      split,
      tinyFootprint: geometry.isFootprintInsidePolygon(
        [2, 2],
        0.2,
        0.2,
        Math.PI / 4,
        [[0, 0], [4, 0], [4, 4], [0, 4]],
      ),
      rotatedFootprint: geometry.isFootprintInsidePolygon(
        [0.4, 0.4],
        0.3,
        0.3,
        Math.PI / 4,
        [[0, 0], [4, 0], [4, 4], [0, 4]],
      ),
      xzOverlap: geometry.polygonsOverlap(rect(0, 0, 4, 4), rect(2, 2, 4, 4)),
      xzTouching: geometry.polygonsOverlap(rect(0, 0, 4, 4), rect(4, 0, 4, 4)),
    }
  })

  expect(result.normalized).toEqual([
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
  ])
  expect(result.split).toEqual([
    [0, 0],
    [2, 0],
    [4, 0],
    [4, 4],
    [0, 4],
  ])
  expect(result.tinyFootprint).toBe(true)
  expect(result.rotatedFootprint).toBe(false)
  expect(result.xzOverlap).toBe(true)
  expect(result.xzTouching).toBe(false)
})

test('clamps furniture into the concave outline instead of the bounding box', async ({ page }) => {
  const result = await page.evaluate(async (vertices) => {
    const geometryPath = '/src/utils/roomGeometry.ts'
    const geometry = await import(geometryPath) as typeof import('../src/utils/roomGeometry')
    const polygon = vertices.map(([x, z]) => [x, z] as [number, number])
    const clamped = geometry.clampFootprintToPolygon([5.5, 5.5], 0.2, 0.2, 0, polygon)

    return {
      targetInsideNotch: geometry.isFootprintInsidePolygon([5.5, 5.5], 0.2, 0.2, 0, polygon),
      clamped,
      clampedInside: geometry.isFootprintInsidePolygon(clamped, 0.2, 0.2, 0, polygon),
    }
  }, L_SHAPE)

  expect(result.targetInsideNotch).toBe(false)
  expect(result.clampedInside).toBe(true)
})

test('migrates v10 rectangle rooms to vertices without changing geometry', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    const options = useSceneStore.persist.getOptions()
    const v10State = {
      furniture: [],
      floorPlan: {
        rooms: [{
          id: 'legacy-rect',
          name: 'Legacy',
          x: 1.5,
          z: -2.25,
          width: 4.5,
          depth: 3.25,
          height: 2.7,
          wallThickness: 0.12,
          doors: [],
          windows: [],
          type: 'living',
          color: null,
          notes: '',
        }],
        selectedRoomId: 'legacy-rect',
        uiMode: 'draw',
        canvas: { width: 18, depth: 14, pixelsPerMeter: 40 },
        snapEnabled: true,
        snapStep: 0.1,
        constraintMessage: null,
      },
    }

    const migrated = await options.migrate?.(v10State, 10) as
      import('../src/store/useSceneStore').SceneState | undefined
    if (!migrated) {
      throw new Error('The v10 migration did not return state.')
    }

    return {
      version: options.version,
      room: migrated.floorPlan.rooms[0],
    }
  })

  expect(result.version).toBe(12)
  expect(result.room).toMatchObject({
    x: 1.5,
    z: -2.25,
    width: 4.5,
    depth: 3.25,
  })
  expect(result.room.vertices).toEqual([
    [1.5, -2.25],
    [6, -2.25],
    [6, 1],
    [1.5, 1],
  ])
})

test('creates a polygon room and validates furniture against its outline', async ({ page }) => {
  const result = await page.evaluate(async (vertices) => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().resetScene()
    useSceneStore.getState().clearHistory()

    const roomId = useSceneStore.getState().createRoom({
      id: 'polygon-room',
      name: 'Ell room',
      x: 0,
      z: 0,
      width: 6,
      depth: 6,
      height: 2.7,
      wallThickness: 0.12,
      vertices: vertices.map(([x, z]) => [x, z] as [number, number]),
      type: 'living',
    })
    const room = useSceneStore.getState().floorPlan.rooms[0]

    useSceneStore.getState().addFurniture({
      id: 'inside-chair',
      type: 'chair',
      roomId: roomId as string,
      position: [-1, 0.5, -1],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    })
    useSceneStore.getState().updateRoom(roomId as string, { height: 3 })
    const allowedHeight = useSceneStore.getState().floorPlan.rooms[0].height

    // Simulate an invalid legacy item; new insertion correctly refuses it.
    useSceneStore.setState(state => ({ furniture: [...state.furniture, {
      id: 'notch-chair',
      type: 'chair',
      roomId: roomId as string,
      position: [2, 0.5, 2],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    }] }))
    useSceneStore.getState().updateRoom(roomId as string, { height: 2.8 })
    const afterBlocked = useSceneStore.getState()

    return {
      roomId,
      room,
      allowedHeight,
      blockedHeight: afterBlocked.floorPlan.rooms[0].height,
      message: afterBlocked.floorPlan.constraintMessage,
      notchItem: afterBlocked.furniture.find((item) => item.id === 'notch-chair'),
    }
  }, L_SHAPE)

  expect(result.roomId).toBe('polygon-room')
  expect(result.room.vertices).toEqual(L_SHAPE)
  expect(result.room).toMatchObject({ x: 0, z: 0, width: 6, depth: 6 })
  expect(result.allowedHeight).toBe(3)
  expect(result.blockedHeight).toBe(3)
  expect(result.message).toContain('chair')
  expect(result.notchItem).toBeTruthy()
})

test('rejects self-intersecting vertex edits without damaging the room', async ({ page }) => {
  const result = await page.evaluate(async (vertices) => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().resetScene()
    useSceneStore.getState().clearHistory()
    const roomId = useSceneStore.getState().createRoom({
      id: 'edit-room',
      name: 'Editable',
      x: 0,
      z: 0,
      width: 6,
      depth: 6,
      height: 2.7,
      wallThickness: 0.12,
      vertices: vertices.map(([x, z]) => [x, z] as [number, number]),
    }) as string

    useSceneStore.getState().updateRoom(roomId, {
      vertices: [
        [0, 0],
        [6, 0],
        [0, 6],
        [6, 6],
      ],
    })
    const afterBad = useSceneStore.getState()

    useSceneStore.getState().updateRoom(roomId, {
      vertices: [
        [0, 0],
        [5, 0],
        [5, 4],
        [1, 4],
        [1, 2],
        [0, 2],
      ],
    })
    const afterGood = useSceneStore.getState().floorPlan.rooms[0]

    return {
      badVertices: afterBad.floorPlan.rooms[0].vertices,
      badMessage: afterBad.floorPlan.constraintMessage,
      goodVertices: afterGood.vertices,
      goodBounds: {
        x: afterGood.x,
        z: afterGood.z,
        width: afterGood.width,
        depth: afterGood.depth,
      },
    }
  }, L_SHAPE)

  expect(result.badVertices).toEqual(L_SHAPE)
  expect(result.badMessage).toContain('cross')
  expect(result.goodVertices).toEqual([
    [0, 0],
    [5, 0],
    [5, 4],
    [1, 4],
    [1, 2],
    [0, 2],
  ])
  expect(result.goodBounds).toEqual({ x: 0, z: 0, width: 5, depth: 4 })
})

test('keeps an inserted midpoint corner so it can be dragged outward', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().resetScene()
    useSceneStore.getState().clearHistory()
    const roomId = useSceneStore.getState().createRoom({
      id: 'split-room',
      name: 'Split',
      x: 0,
      z: 0,
      width: 4,
      depth: 4,
      height: 2.7,
      wallThickness: 0.12,
    }) as string

    useSceneStore.getState().updateRoom(roomId, {
      vertices: [
        [0, 0],
        [2, 0],
        [4, 0],
        [4, 4],
        [0, 4],
      ],
    })
    const afterInsert = useSceneStore.getState().floorPlan.rooms[0]

    useSceneStore.getState().updateRoom(roomId, {
      vertices: [
        [0, 0],
        [2, -1],
        [4, 0],
        [4, 4],
        [0, 4],
      ],
    })
    const afterDrag = useSceneStore.getState().floorPlan.rooms[0]

    return {
      insertedVertices: afterInsert.vertices,
      draggedVertices: afterDrag.vertices,
      draggedBounds: {
        x: afterDrag.x,
        z: afterDrag.z,
        width: afterDrag.width,
        depth: afterDrag.depth,
      },
      message: useSceneStore.getState().floorPlan.constraintMessage,
    }
  })

  expect(result.insertedVertices).toHaveLength(5)
  expect(result.draggedVertices).toEqual([
    [0, 0],
    [2, -1],
    [4, 0],
    [4, 4],
    [0, 4],
  ])
  expect(result.draggedBounds).toEqual({ x: 0, z: -1, width: 4, depth: 5 })
  expect(result.message).toBeNull()
})

test('renders a concave polygon room in the 3D scene', async ({ page }) => {
  test.setTimeout(90_000)
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.evaluate(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'New Project', exact: true }).first().click()
  await page.getByPlaceholder('My Living Room').fill('Polygon 3D')
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()
  await expect(page).toHaveURL(/\/app\/room_/)
  await expect(
    page.getByRole('application', { name: 'Floor map drawing canvas' }),
  ).toBeVisible()

  const room = await page.evaluate(async () => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    const current = useSceneStore.getState().floorPlan.rooms[0]
    const vertices: [number, number][] = [
      [current.x, current.z],
      [current.x + current.width, current.z],
      [current.x + current.width, current.z + current.depth * 0.5],
      [current.x + current.width * 0.5, current.z + current.depth * 0.5],
      [current.x + current.width * 0.5, current.z + current.depth],
      [current.x, current.z + current.depth],
    ]
    useSceneStore.getState().updateRoom(current.id, { vertices })

    const updated = useSceneStore.getState().floorPlan.rooms[0]
    return { id: updated.id, vertices: updated.vertices, message: useSceneStore.getState().floorPlan.constraintMessage }
  })

  expect(room.vertices).toHaveLength(6)
  expect(room.message).toBeNull()

  await page.getByRole('button', { name: '3D Visualize', exact: true }).click()
  const stage3D = page.locator('.editor-canvas-stage')
  await expect(stage3D).toHaveAttribute('data-renderer-ready', 'true', { timeout: 30_000 })
  await expect(stage3D).toHaveAttribute('data-scene-rooms', '1')
  await expect(page.locator('canvas')).toBeVisible()

  expect(pageErrors).toEqual([])
})

test('moves polygon rooms with their vertices and allows rooms inside a notch', async ({ page }) => {
  const result = await page.evaluate(async (vertices) => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().resetScene()
    useSceneStore.getState().clearHistory()

    const roomId = useSceneStore.getState().createRoom({
      id: 'move-room',
      name: 'Ell room',
      x: 0,
      z: 0,
      width: 6,
      depth: 6,
      height: 2.7,
      wallThickness: 0.12,
      vertices: vertices.map(([x, z]) => [x, z] as [number, number]),
    }) as string

    const moved = useSceneStore.getState().moveRoom(roomId, 2, 1)
    const movedRoom = useSceneStore.getState().floorPlan.rooms[0]

    const notchRoomId = useSceneStore.getState().createRoom({
      id: 'notch-room',
      name: 'Notch room',
      x: 5.25,
      z: 4.25,
      width: 2.5,
      depth: 2.5,
      height: 2.7,
      wallThickness: 0.12,
    })
    const overlapMessageAfterNotch = useSceneStore.getState().floorPlan.constraintMessage

    const blockedId = useSceneStore.getState().createRoom({
      id: 'blocked-room',
      name: 'Blocked room',
      x: 2,
      z: 2,
      width: 2,
      depth: 2,
      height: 2.7,
      wallThickness: 0.12,
    })

    return {
      moved,
      movedVertices: movedRoom.vertices,
      movedBounds: { x: movedRoom.x, z: movedRoom.z },
      furnitureInside: movedRoom.vertices,
      notchRoomId,
      overlapMessageAfterNotch,
      blockedId,
      finalMessage: useSceneStore.getState().floorPlan.constraintMessage,
    }
  }, L_SHAPE)

  expect(result.moved).toBe(true)
  expect(result.movedVertices).toEqual(L_SHAPE.map(([x, z]) => [x + 2, z + 1]))
  expect(result.movedBounds).toEqual({ x: 2, z: 1 })
  expect(result.notchRoomId).toBe('notch-room')
  expect(result.overlapMessageAfterNotch).toBeNull()
  expect(result.blockedId).toBeNull()
  expect(result.finalMessage).toContain('overlaps')
})
