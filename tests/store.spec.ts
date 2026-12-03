import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('migrates v6 scene data without resurrecting legacy fields', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    const options = useSceneStore.persist.getOptions()
    const legacyState = {
      room: { width: 99, depth: 99, height: 9 },
      furniture: [{
        id: 'legacy-chair',
        type: 'chair',
        position: [0, 0.4, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      }],
      floorPlan: {
        rooms: [{
          id: 'legacy-room',
          x: 0,
          z: 0,
          width: 7,
          depth: 6,
          height: 2.8,
          wallThickness: 0.12,
        }],
        selectedRoomId: 'legacy-room',
        livePreview: true,
      },
    }

    const migrated = await options.migrate?.(legacyState, 6) as
      import('../src/store/useSceneStore').SceneState | undefined
    if (!migrated) {
      throw new Error('The scene migration did not return state.')
    }

    useSceneStore.setState(migrated)
    useSceneStore.getState().setUiMode('visualize')
    const persisted = JSON.parse(window.localStorage.getItem('roometry-scene') ?? '{}')

    return {
      version: options.version,
      room: migrated.floorPlan.rooms[0],
      furnitureRoomId: migrated.furniture[0]?.roomId,
      hasRoom: 'room' in migrated,
      hasLivePreview: 'livePreview' in migrated.floorPlan,
      persistedHasRoom: 'room' in persisted.state,
      persistedHasLivePreview: 'livePreview' in persisted.state.floorPlan,
      persistedHasHistory: 'history' in persisted.state,
      persistedVersion: persisted.version,
    }
  })

  expect(result.version).toBe(11)
  expect(result.room).toMatchObject({
    id: 'legacy-room',
    name: 'Room 1',
    width: 7,
    depth: 6,
    height: 2.8,
    doors: [],
    type: 'other',
    color: null,
    notes: '',
  })
  expect(result.furnitureRoomId).toBe('legacy-room')
  expect(result).toMatchObject({
    hasRoom: false,
    hasLivePreview: false,
    persistedHasRoom: false,
    persistedHasLivePreview: false,
    persistedHasHistory: false,
    persistedVersion: 11,
  })
})

test('migrates v7 rooms and keeps their saved geometry', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    const options = useSceneStore.persist.getOptions()
    const v7State = {
      walls: {},
      floor: {},
      ceiling: {},
      furniture: [],
      floorPlan: {
        rooms: [{
          id: 'v7-room',
          name: 'Kitchen',
          x: 2,
          z: -3,
          width: 5,
          depth: 4,
          height: 2.6,
          wallThickness: 0.15,
          doors: [],
        }],
        selectedRoomId: 'v7-room',
        uiMode: 'draw',
        canvas: { width: 18, depth: 14, pixelsPerMeter: 40 },
        snapEnabled: true,
        snapStep: 0.5,
        constraintMessage: 'stale',
      },
    }

    const migrated = await options.migrate?.(v7State, 7) as
      import('../src/store/useSceneStore').SceneState | undefined
    if (!migrated) {
      throw new Error('The v7 migration did not return state.')
    }

    return {
      room: migrated.floorPlan.rooms[0],
      selectedRoomId: migrated.floorPlan.selectedRoomId,
      constraintMessage: migrated.floorPlan.constraintMessage,
      snapStep: migrated.floorPlan.snapStep,
      past: migrated.history.past.length,
      future: migrated.history.future.length,
      documentRevision: migrated.documentRevision,
      lastSavedRevision: migrated.lastSavedRevision,
    }
  })

  expect(result.room).toMatchObject({
    id: 'v7-room',
    name: 'Kitchen',
    x: 2,
    z: -3,
    width: 5,
    depth: 4,
    height: 2.6,
    type: 'other',
    color: null,
    notes: '',
  })
  expect(result).toMatchObject({
    selectedRoomId: 'v7-room',
    constraintMessage: null,
    snapStep: 0.5,
    past: 0,
    future: 0,
    documentRevision: 0,
    lastSavedRevision: 0,
  })
})

test('migrates v8 rooms with an empty window list', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    const options = useSceneStore.persist.getOptions()
    const v8State = {
      furniture: [],
      floorPlan: {
        rooms: [{
          id: 'v8-room',
          name: 'Lounge',
          x: 1,
          z: -2,
          width: 6,
          depth: 5,
          height: 2.8,
          wallThickness: 0.15,
          doors: [{ id: 'door-1', wall: 'north', offset: 0, width: 1, height: 2.1 }],
          type: 'living',
          color: '#dde2d2',
          notes: 'Keep the sofa.',
        }],
        selectedRoomId: 'v8-room',
        uiMode: 'draw',
        canvas: { width: 18, depth: 14, pixelsPerMeter: 36 },
        snapEnabled: true,
        snapStep: 0.1,
        constraintMessage: null,
      },
    }

    const migrated = await options.migrate?.(v8State, 8) as
      import('../src/store/useSceneStore').SceneState | undefined
    if (!migrated) {
      throw new Error('The v8 migration did not return state.')
    }

    return {
      windows: migrated.floorPlan.rooms[0]?.windows,
      doors: migrated.floorPlan.rooms[0]?.doors,
      type: migrated.floorPlan.rooms[0]?.type,
      notes: migrated.floorPlan.rooms[0]?.notes,
    }
  })

  expect(result).toEqual({
    windows: [],
    doors: [{ id: 'door-1', wall: 'north', offset: 0, width: 1, height: 2.1 }],
    type: 'living',
    notes: 'Keep the sofa.',
  })
})

test('adds, clamps, duplicates and removes windows', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().resetScene()
    useSceneStore.getState().clearHistory()

    const roomId = useSceneStore.getState().createRoom({
      id: 'window-room',
      name: 'Studio',
      x: 0,
      z: 0,
      width: 4,
      depth: 4,
      height: 2.7,
      wallThickness: 0.12,
    }) as string

    useSceneStore.getState().upsertWindow(roomId, {
      id: 'window-1',
      wall: 'north',
      offset: 99,
      width: 99,
      height: 99,
      sill: -5,
    })

    const addedRoom = useSceneStore.getState().floorPlan.rooms[0]
    const copyId = useSceneStore.getState().duplicateRoom(roomId) as string
    const copiedRoom = useSceneStore.getState().floorPlan.rooms.find((room) => room.id === copyId)

    useSceneStore.getState().removeWindow(roomId, 'window-1')
    const afterRemove = useSceneStore.getState().floorPlan.rooms[0]

    return {
      added: addedRoom?.windows[0],
      copyWindows: copiedRoom?.windows,
      afterRemove: afterRemove?.windows,
    }
  })

  expect(result.added).toMatchObject({
    id: 'window-1',
    wall: 'north',
    width: 3.8,
    height: 2.6,
    sill: 0,
    offset: 0.1,
  })
  expect(result.copyWindows).toHaveLength(1)
  expect(result.copyWindows?.[0]?.id).not.toBe('window-1')
  expect(result.copyWindows?.[0]).toMatchObject({ wall: 'north', width: 3.8, height: 2.6 })
  expect(result.afterRemove).toEqual([])
})

test('quantizes room geometry and normalizes room metadata', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().resetScene()
    useSceneStore.getState().clearHistory()

    const roomId = useSceneStore.getState().createRoom({
      id: 'quantized-room',
      name: 'Studio',
      x: 2.04,
      z: 1.06,
      width: 4.04,
      depth: 3.96,
      height: 2.7,
      wallThickness: 0.12,
      type: 'kitchen',
      color: '#AABBCC',
      notes: 'n'.repeat(600),
    })
    const room = useSceneStore.getState().floorPlan.rooms.find((entry) => entry.id === roomId)

    return {
      roomId,
      room,
      notesLength: room?.notes.length,
    }
  })

  expect(result.roomId).toBe('quantized-room')
  expect(result.room).toMatchObject({
    x: 2,
    z: 1.1,
    width: 4,
    depth: 4,
    type: 'kitchen',
    color: '#aabbcc',
  })
  expect(result.notesLength).toBe(500)
})

test('coalesces quick edits into one undo step and redo restores them', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().resetScene()
    useSceneStore.getState().clearHistory()

    const roomId = useSceneStore.getState().createRoom({
      id: 'history-room',
      name: 'Studio',
      x: 0,
      z: 0,
      width: 4,
      depth: 4,
      height: 2.7,
      wallThickness: 0.12,
      type: 'living',
    })
    useSceneStore.getState().updateRoom(roomId as string, { notes: 'A' })
    useSceneStore.getState().updateRoom(roomId as string, { notes: 'AB' })
    const afterEdits = useSceneStore.getState()

    afterEdits.undo()
    const afterUndo = useSceneStore.getState()
    afterUndo.redo()
    const afterRedo = useSceneStore.getState()

    return {
      pastAfterEdits: afterEdits.history.past.length,
      futureAfterEdits: afterEdits.history.future.length,
      notesAfterEdits: afterEdits.floorPlan.rooms[0]?.notes,
      revisionAfterEdits: afterEdits.documentRevision,
      pastAfterUndo: afterUndo.history.past.length,
      futureAfterUndo: afterUndo.history.future.length,
      notesAfterUndo: afterUndo.floorPlan.rooms[0]?.notes,
      notesAfterRedo: afterRedo.floorPlan.rooms[0]?.notes,
      pastAfterRedo: afterRedo.history.past.length,
    }
  })

  expect(result).toMatchObject({
    pastAfterEdits: 2,
    futureAfterEdits: 0,
    notesAfterEdits: 'AB',
    revisionAfterEdits: 3,
    pastAfterUndo: 1,
    futureAfterUndo: 1,
    notesAfterUndo: '',
    notesAfterRedo: 'AB',
    pastAfterRedo: 2,
  })
})

test('duplicates a room into free space and reports blocked duplicates', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    useSceneStore.getState().resetScene()
    useSceneStore.getState().clearHistory()

    const roomId = useSceneStore.getState().createRoom({
      id: 'duplicate-source',
      name: 'Studio',
      x: 0,
      z: 0,
      width: 4,
      depth: 4,
      height: 2.7,
      wallThickness: 0.12,
      type: 'office',
      color: '#dde2d2',
      notes: 'Keep the desk by the window.',
    })
    const copyId = useSceneStore.getState().duplicateRoom(roomId as string)
    const afterDuplicate = useSceneStore.getState()
    const copy = afterDuplicate.floorPlan.rooms.find((entry) => entry.id === copyId)

    useSceneStore.getState().resetScene()
    useSceneStore.getState().createRoom({
      id: 'filler',
      name: 'Filler',
      x: -9,
      z: -7,
      width: 18,
      depth: 14,
      height: 2.7,
      wallThickness: 0.12,
    })
    const blockedCopyId = useSceneStore.getState().duplicateRoom('filler')
    const afterBlocked = useSceneStore.getState()

    return {
      copyId,
      copy,
      copySelected: afterDuplicate.floorPlan.selectedRoomId === copyId,
      blockedCopyId,
      blockedMessage: afterBlocked.floorPlan.constraintMessage,
    }
  })

  expect(result.copyId).toBeTruthy()
  expect(result.copy).toMatchObject({
    name: 'Studio copy',
    x: 4,
    z: 0,
    width: 4,
    depth: 4,
    type: 'office',
    color: '#dde2d2',
    notes: 'Keep the desk by the window.',
  })
  expect(result.copySelected).toBe(true)
  expect(result.blockedCopyId).toBeNull()
  expect(result.blockedMessage).toContain('No free space')
})

test('keeps the selected room as the only editable room geometry', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const sceneModulePath = '/src/store/useSceneStore.ts'
    const { useSceneStore } = await import(sceneModulePath) as typeof import('../src/store/useSceneStore')
    const store = useSceneStore.getState()
    store.resetScene()

    const roomId = store.createRoom({
      id: 'room-a',
      name: 'Studio',
      x: 0,
      z: 0,
      width: 4,
      depth: 4,
      height: 2.7,
      wallThickness: 0.12,
    })
    const overlappingRoomId = store.createRoom({
      id: 'room-b',
      x: 0,
      z: 0,
      width: 4,
      depth: 4,
      height: 2.7,
      wallThickness: 0.12,
    })

    useSceneStore.getState().setSelectedRoomDimensions({ width: 6, depth: 5, height: 2.9 })
    const state = useSceneStore.getState()

    return {
      roomId,
      overlappingRoomId,
      selectedRoomId: state.floorPlan.selectedRoomId,
      rooms: state.floorPlan.rooms,
      hasMirroredRoom: 'room' in state,
      constraintMessage: state.floorPlan.constraintMessage,
    }
  })

  expect(result.roomId).toBe('room-a')
  expect(result.overlappingRoomId).toBeNull()
  expect(result.selectedRoomId).toBe('room-a')
  expect(result.rooms).toHaveLength(1)
  expect(result.rooms[0]).toMatchObject({ width: 6, depth: 5, height: 2.9 })
  expect(result.hasMirroredRoom).toBe(false)
  expect(result.constraintMessage).toBeNull()
})
