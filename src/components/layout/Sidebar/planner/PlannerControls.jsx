// Planner tab controls for the sidebar.
import ControlSection from '../ControlSection'
import DesignMetricsSection from '../DesignMetricsSection'
import { ControlIcon } from '@components/ui/ControlIcons'
import NumberField from '@components/ui/NumberField'
import { getRoomPolygon } from '@store/useSceneStore'
import { getPolygonBounds, isAxisAlignedRectangle, rectPolygon } from '@utils/roomGeometry'
import { ROOM_TYPES, resolveRoomColor } from '@/config/roomTypes'

export default function PlannerControls({
  floorPlan,
  canvas,
  selectedRoom,
  wallOrder,
  doorWall,
  doorOffset,
  doorWidth,
  doorHeight,
  setDoorWall,
  setDoorOffset,
  setDoorWidth,
  setDoorHeight,
  windowId,
  windowWall,
  windowOffset,
  windowWidth,
  windowHeight,
  windowSill,
  setWindowId,
  setWindowWall,
  setWindowOffset,
  setWindowWidth,
  setWindowHeight,
  setWindowSill,
  setCanvasSettings,
  setSnapSettings,
  selectRoom,
  moveRoom,
  updateRoom,
  removeRoom,
  duplicateRoom,
  setSelectedRoomDimensions,
  setCameraMode,
  setUiMode,
  commitNumeric,
  upsertDoor,
  removeDoor,
  upsertWindow,
  removeWindow,
  showAdvanced = true,
  onShowAdvanced,
}) {
  const currentWallDoor = selectedRoom?.doors.find((door) => door.wall === doorWall)
  const editingWindow = selectedRoom?.windows.find((window) => window.id === windowId)
  const spanAlong = (room, wall) =>
    wall === 'north' || wall === 'south' ? room?.width ?? 0 : room?.depth ?? 0
  const doorLimit = Math.max(0, Number((spanAlong(selectedRoom, doorWall) / 2 - doorWidth / 2).toFixed(2)))
  const windowLimit = Math.max(0, Number((spanAlong(selectedRoom, windowWall) / 2 - windowWidth / 2).toFixed(2)))

  // Presets act immediately on an opening that already exists on this wall;
  // for a new opening they just seed the Offset field for Add.
  const applyDoorOffset = (offset) => {
    setDoorOffset(offset)
    if (currentWallDoor) {
      upsertDoor(selectedRoom.id, {
        id: currentWallDoor.id,
        wall: doorWall,
        offset,
        width: doorWidth,
        height: doorHeight,
      })
    }
  }
  const applyWindowOffset = (offset) => {
    setWindowOffset(offset)
    if (editingWindow) {
      upsertWindow(selectedRoom.id, {
        id: editingWindow.id,
        wall: windowWall,
        offset,
        width: windowWidth,
        height: windowHeight,
        sill: windowSill,
      })
    }
  }
  const handleDoorWallChange = (wall) => {
    setDoorWall(wall)
    const existing = selectedRoom?.doors.find((door) => door.wall === wall)
    if (existing) {
      setDoorOffset(existing.offset)
      setDoorWidth(existing.width)
      setDoorHeight(existing.height)
    } else {
      setDoorOffset(0)
      setDoorWidth(1)
      setDoorHeight(2.1)
    }
  }

  return (
    <>
      <ControlSection
        title="Workspace"
        icon="workspace"
        defaultOpen
        hint="The size of your drawing area. Grid lines and snapping use metres."
      >
        <div className="inline-row inline-row-3">
          <label>
            Canvas width
            <input
              type="number"
              min="6"
              max="200"
              step="1"
              defaultValue={canvas.width}
              key={`workspace-width-${canvas.width}`}
              onBlur={(e) =>
                commitNumeric(e.target.value, (value) => setCanvasSettings({ width: value }))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur()
                }
              }}
            />
          </label>
          <label>
            Canvas depth
            <input
              type="number"
              min="6"
              max="200"
              step="1"
              defaultValue={canvas.depth}
              key={`workspace-depth-${canvas.depth}`}
              onBlur={(e) =>
                commitNumeric(e.target.value, (value) => setCanvasSettings({ depth: value }))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur()
                }
              }}
            />
          </label>
          <label>
            Grid size (px/m)
            <input
              type="number"
              min="16"
              max="140"
              step="1"
              defaultValue={canvas.pixelsPerMeter}
              key={`workspace-ppm-${canvas.pixelsPerMeter}`}
              onBlur={(e) =>
                commitNumeric(e.target.value, (value) =>
                  setCanvasSettings({ pixelsPerMeter: value }),
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur()
                }
              }}
            />
          </label>
        </div>

        <p className="subtle-note">
          <span className="icon-label">
            <ControlIcon name="pan" size={14} />
            Move canvas: Shift + drag
          </span>
        </p>
        <p className="subtle-note">
          <span className="icon-label">
            <ControlIcon name="zoom" size={14} />
            Zoom: mouse wheel
          </span>
        </p>

        <label className="toggle">
          <input
            type="checkbox"
            checked={floorPlan.snapEnabled}
            onChange={(e) => setSnapSettings({ enabled: e.target.checked })}
          />
          <span className="icon-label">
            <ControlIcon name="workspace" size={14} />
            Snap to grid
          </span>
        </label>

        <label>
          Snap spacing (m)
          <NumberField
            min={0.05}
            max={1}
            step={0.05}
            value={floorPlan.snapStep}
            onCommit={(value) => setSnapSettings({ step: value })}
          />
        </label>
      </ControlSection>

      <ControlSection
        title="Rooms"
        icon="rooms"
        defaultOpen
        hint="Drag on the empty grid to draw a new room, then name it and set its size here."
      >
        <label>
          Selected Room
          <select
            value={floorPlan.selectedRoomId ?? ''}
            onChange={(e) => selectRoom(e.target.value || null)}
          >
            <option value="">None</option>
            {floorPlan.rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </select>
        </label>

        {floorPlan.rooms.length > 0 && (
          <div className="room-chip-grid" role="list" aria-label="Rooms quick select">
            {floorPlan.rooms.map((room) => (
              <button
                key={room.id}
                type="button"
                className={`room-chip ${room.id === floorPlan.selectedRoomId ? 'active' : ''}`}
                onClick={() => selectRoom(room.id)}
              >
                {room.name}
              </button>
            ))}
          </div>
        )}

        {selectedRoom && (
          <>
            <label>
              Room Name
              <input
                type="text"
                value={selectedRoom.name}
                onChange={(e) =>
                  updateRoom(selectedRoom.id, { name: e.target.value || selectedRoom.name })
                }
              />
            </label>

            <div className="inline-row inline-row-2">
              <label>
                Room Type
                <select
                  value={selectedRoom.type}
                  onChange={(e) => updateRoom(selectedRoom.id, { type: e.target.value })}
                >
                  {Object.entries(ROOM_TYPES).map(([value, meta]) => (
                    <option key={value} value={value}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Floor Colour
                <span className="room-color-row">
                  <input
                    type="color"
                    value={resolveRoomColor(selectedRoom)}
                    aria-label="Room floor colour"
                    onChange={(e) => updateRoom(selectedRoom.id, { color: e.target.value })}
                  />
                  {selectedRoom.color ? (
                    <button
                      type="button"
                      className="room-color-reset"
                      onClick={() => updateRoom(selectedRoom.id, { color: null })}
                    >
                      Use type colour
                    </button>
                  ) : (
                    <span className="room-color-hint">Type default</span>
                  )}
                </span>
              </label>
            </div>

            <label>
              Room Notes
              <textarea
                rows={3}
                maxLength={500}
                value={selectedRoom.notes ?? ''}
                placeholder="Measurements, layout ideas, reminders…"
                onChange={(e) => updateRoom(selectedRoom.id, { notes: e.target.value })}
              />
              <span className="subtle-note room-notes-count">
                {(selectedRoom.notes ?? '').length}/500
              </span>
            </label>

            <div className="inline-row">
              <label>
                Width (m)
                <NumberField
                  min={1}
                  step={0.1}
                  value={selectedRoom.width}
                  onCommit={(value) => setSelectedRoomDimensions({ width: value })}
                />
              </label>
              <label>
                Depth (m)
                <NumberField
                  min={1}
                  step={0.1}
                  value={selectedRoom.depth}
                  onCommit={(value) => setSelectedRoomDimensions({ depth: value })}
                />
              </label>
              <label>
                Height (m)
                <NumberField
                  min={2}
                  step={0.1}
                  value={selectedRoom.height}
                  onCommit={(value) => setSelectedRoomDimensions({ height: value })}
                />
              </label>
            </div>

            <div className="inline-row inline-row-2">
              <label>
                Origin X
                <NumberField
                  step={0.1}
                  value={selectedRoom.x}
                  onCommit={(value) => updateRoom(selectedRoom.id, { x: value })}
                />
              </label>
              <label>
                Origin Z
                <NumberField
                  step={0.1}
                  value={selectedRoom.z}
                  onCommit={(value) => updateRoom(selectedRoom.id, { z: value })}
                />
              </label>
            </div>

            <label>
              Wall Thickness (m)
              <NumberField
                min={0.05}
                step={0.01}
                value={selectedRoom.wallThickness}
                onCommit={(value) => updateRoom(selectedRoom.id, { wallThickness: value })}
              />
            </label>

            <div className="inline-row inline-row-2">
              <button
                type="button"
                onClick={() => {
                  setCameraMode('orbit')
                  setUiMode('visualize')
                }}
              >
                <span className="icon-label">
                  <ControlIcon name="visualize" size={14} />
                  Visualize
                </span>
              </button>
              <button type="button" onClick={() => duplicateRoom(selectedRoom.id)}>
                <span className="icon-label">
                  <ControlIcon name="copy" size={14} />
                  Duplicate
                </span>
              </button>
            </div>
            <button type="button" onClick={() => removeRoom(selectedRoom.id)}>
              Remove Room
            </button>

            <div className="nudge-grid">
              <span className="icon-label">
                <ControlIcon name="move" size={14} />
                Move by 1m
              </span>
              <button
                type="button"
                onClick={() => moveRoom(selectedRoom.id, selectedRoom.x, selectedRoom.z - 1)}
              >
                Up
              </button>
              <div className="nudge-row">
                <button
                  type="button"
                  onClick={() => moveRoom(selectedRoom.id, selectedRoom.x - 1, selectedRoom.z)}
                >
                  Left
                </button>
                <button
                  type="button"
                  onClick={() => moveRoom(selectedRoom.id, selectedRoom.x + 1, selectedRoom.z)}
                >
                  Right
                </button>
              </div>
              <button
                type="button"
                onClick={() => moveRoom(selectedRoom.id, selectedRoom.x, selectedRoom.z + 1)}
              >
                Down
              </button>
            </div>
          </>
        )}
      </ControlSection>

      {!showAdvanced && (
        <button type="button" className="more-tools-btn" onClick={onShowAdvanced}>
          <span className="icon-label">
            <ControlIcon name="doors" size={14} />
            More tools: doors, windows, room shape
          </span>
        </button>
      )}

      {showAdvanced && selectedRoom && (() => {
        const outline = getRoomPolygon(selectedRoom)
        const rectangular = isAxisAlignedRectangle(outline)
        const bounds = getPolygonBounds(outline)
        const previewScale = Math.min(
          (64 - 8) / Math.max(bounds.width, 0.001),
          (44 - 8) / Math.max(bounds.depth, 0.001),
        )
        const previewPoint = ([x, z]) =>
          `${4 + (x - bounds.minX) * previewScale},${4 + (z - bounds.minZ) * previewScale}`

        return (
          <ControlSection
            title="Room shape"
            icon="rooms"
            defaultOpen
            hint="Turn on Edit room corners in the canvas toolbar, then drag a corner handle. Click a hollow dot between corners to add one; select a corner and press Delete to remove it."
          >
            <div className="room-shape-summary">
              <svg
                className="room-shape-preview"
                viewBox="0 0 64 44"
                aria-hidden="true"
                focusable="false"
              >
                <polygon points={outline.map(previewPoint).join(' ')} />
                {outline.map((point, index) => {
                  const [cx, cy] = previewPoint(point).split(',')
                  return (
                    <circle key={`shape-dot-${index}`} cx={cx} cy={cy} r={1.7} />
                  )
                })}
              </svg>
              <p className="subtle-note">
                <strong>{rectangular ? 'Rectangle' : 'Custom outline'}</strong>
                <span>
                  {outline.length} corner{outline.length === 1 ? '' : 's'}
                </span>
              </p>
            </div>
            <button
              type="button"
              disabled={rectangular}
              title={
                rectangular
                  ? 'This room is already an axis-aligned rectangle'
                  : 'Restore an axis-aligned rectangle'
              }
              onClick={() =>
                updateRoom(selectedRoom.id, {
                  vertices: rectPolygon(
                    selectedRoom.x,
                    selectedRoom.z,
                    selectedRoom.width,
                    selectedRoom.depth,
                  ),
                })
              }
            >
              Reset to rectangle
            </button>
          </ControlSection>
        )
      })()}

      {showAdvanced && selectedRoom && (
        <ControlSection title="Doors" icon="doors" hint="One configurable door per wall.">
          <label>
            Wall
            <select value={doorWall} onChange={(e) => handleDoorWallChange(e.target.value)}>
              {wallOrder.map((wallKey) => (
                <option key={wallKey} value={wallKey}>
                  {wallKey}
                </option>
              ))}
            </select>
          </label>

          <div className="inline-row">
            <label>
              Offset
              <NumberField
                step={0.1}
                value={doorOffset}
                onCommit={setDoorOffset}
              />
            </label>
            <label>
              Width
              <NumberField
                min={0.6}
                step={0.1}
                value={doorWidth}
                onCommit={setDoorWidth}
              />
            </label>
            <label>
              Height
              <NumberField
                min={1.8}
                step={0.1}
                value={doorHeight}
                onCommit={setDoorHeight}
              />
            </label>
          </div>

          <div className="inline-row inline-row-3">
            <button
              type="button"
              title={`Flush with the wall's start (${-doorLimit} m)`}
              onClick={() => applyDoorOffset(-doorLimit)}
            >
              Start
            </button>
            <button type="button" onClick={() => applyDoorOffset(0)}>
              Centre
            </button>
            <button
              type="button"
              title={`Flush with the wall's end (${doorLimit} m)`}
              onClick={() => applyDoorOffset(doorLimit)}
            >
              End
            </button>
          </div>
          <p className="subtle-note">
            Offset is measured from the wall centre; negative values move toward the wall&apos;s
            start.
          </p>

          <button
            type="button"
            onClick={() =>
              upsertDoor(selectedRoom.id, {
                id: currentWallDoor?.id,
                wall: doorWall,
                offset: doorOffset,
                width: doorWidth,
                height: doorHeight,
              })
            }
          >
            {currentWallDoor ? 'Update Door' : 'Add Door'} ({doorWall})
          </button>

          {currentWallDoor && (
            <button type="button" onClick={() => removeDoor(selectedRoom.id, currentWallDoor.id)}>
              Remove {doorWall} Door
            </button>
          )}

          <ul className="furniture-list compact-list">
            {selectedRoom.doors.map((door) => (
              <li key={door.id}>
                <span>
                  {door.wall}: {door.width.toFixed(1)} x {door.height.toFixed(1)}
                </span>
                <span className="opening-row-actions">
                  <button
                    type="button"
                    onClick={() => {
                      setDoorWall(door.wall)
                      setDoorOffset(door.offset)
                      setDoorWidth(door.width)
                      setDoorHeight(door.height)
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${door.wall} door`}
                    onClick={() => removeDoor(selectedRoom.id, door.id)}
                  >
                    Remove
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </ControlSection>
      )}

      {showAdvanced && selectedRoom && (
        <ControlSection
          title="Windows"
          icon="windows"
          hint="Add glazed openings to any wall; sill is measured from the floor."
        >
          <label>
            Wall
            <select value={windowWall} onChange={(e) => setWindowWall(e.target.value)}>
              {wallOrder.map((wallKey) => (
                <option key={wallKey} value={wallKey}>
                  {wallKey}
                </option>
              ))}
            </select>
          </label>

          <div className="inline-row inline-row-2">
            <label>
              Offset
              <NumberField step={0.1} value={windowOffset} onCommit={setWindowOffset} />
            </label>
            <label>
              Width
              <NumberField min={0.4} step={0.1} value={windowWidth} onCommit={setWindowWidth} />
            </label>
          </div>

          <div className="inline-row inline-row-2">
            <label>
              Height
              <NumberField min={0.3} step={0.1} value={windowHeight} onCommit={setWindowHeight} />
            </label>
            <label>
              Sill (m)
              <NumberField min={0} step={0.1} value={windowSill} onCommit={setWindowSill} />
            </label>
          </div>

          <div className="inline-row inline-row-3">
            <button
              type="button"
              title={`Flush with the wall's start (${-windowLimit} m)`}
              onClick={() => applyWindowOffset(-windowLimit)}
            >
              Start
            </button>
            <button type="button" onClick={() => applyWindowOffset(0)}>
              Centre
            </button>
            <button
              type="button"
              title={`Flush with the wall's end (${windowLimit} m)`}
              onClick={() => applyWindowOffset(windowLimit)}
            >
              End
            </button>
          </div>
          <p className="subtle-note">
            Offset is measured from the wall centre; negative values move toward the wall&apos;s
            start.
          </p>

          <button
            type="button"
            onClick={() => {
              upsertWindow(selectedRoom.id, {
                id: editingWindow?.id,
                wall: windowWall,
                offset: windowOffset,
                width: windowWidth,
                height: windowHeight,
                sill: windowSill,
              })
              setWindowId(null)
            }}
          >
            {editingWindow ? 'Update Window' : 'Add Window'} ({windowWall})
          </button>

          {editingWindow && (
            <button type="button" onClick={() => removeWindow(selectedRoom.id, editingWindow.id)}>
              Remove {windowWall} Window
            </button>
          )}

          <ul className="furniture-list compact-list">
            {(selectedRoom.windows ?? []).map((window) => (
              <li key={window.id}>
                <span>
                  {window.wall}: {window.width.toFixed(1)} x {window.height.toFixed(1)}m, sill{' '}
                  {window.sill.toFixed(1)}m
                </span>
                <span className="opening-row-actions">
                  <button
                    type="button"
                    onClick={() => {
                      setWindowId(window.id)
                      setWindowWall(window.wall)
                      setWindowOffset(window.offset)
                      setWindowWidth(window.width)
                      setWindowHeight(window.height)
                      setWindowSill(window.sill)
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${window.wall} window`}
                    onClick={() => {
                      removeWindow(selectedRoom.id, window.id)
                      if (windowId === window.id) {
                        setWindowId(null)
                      }
                    }}
                  >
                    Remove
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </ControlSection>
      )}

      {showAdvanced && <DesignMetricsSection />}
    </>
  )
}
