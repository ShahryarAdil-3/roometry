// SVG geometry for room outlines, doors, windows and alignment guides.
import { resolveRoomColor } from '@/config/roomTypes'
import { toScreenFromWorld } from '@utils/floorMap'

const clampWidth = (value) => Math.max(1, value)

export default function PlanGeometry({
  rooms,
  selectedRoomId,
  canvasRect,
  pixelsPerMeter,
  view,
  guides,
  onSelectRoom,
  onBeginDrag,
}) {
  if (!canvasRect) {
    return null
  }

  const scale = pixelsPerMeter * view.zoom
  const toScreen = (x, z) => toScreenFromWorld({ x, z }, canvasRect, pixelsPerMeter, view)

  return (
    <svg
      className="plan-geometry"
      width="100%"
      height="100%"
      aria-hidden="true"
      focusable="false"
    >
      {rooms.map((room) => {
        const topLeft = toScreen(room.x, room.z)
        const width = room.width * scale
        const height = room.depth * scale
        const wallStroke = clampWidth(room.wallThickness * scale)
        const selected = room.id === selectedRoomId

        return (
          <g
            key={room.id}
            className={`plan-room ${selected ? 'selected' : ''}`}
            style={{ '--room-color': resolveRoomColor(room) }}
          >
            <rect
              className="plan-room-fill"
              x={topLeft.x}
              y={topLeft.y}
              width={width}
              height={height}
              rx={6}
              strokeWidth={selected ? 2 : wallStroke}
              onPointerDown={(event) => onBeginDrag?.(event, room)}
              onClick={(event) => {
                event.stopPropagation()
                onSelectRoom?.(room.id)
              }}
            />

            {room.doors.map((door) => (
              <DoorGeometry
                key={door.id}
                room={room}
                door={door}
                scale={scale}
                toScreen={toScreen}
              />
            ))}

            {room.windows.map((window) => (
              <WindowGeometry
                key={window.id}
                room={room}
                window={window}
                toScreen={toScreen}
              />
            ))}
          </g>
        )
      })}

      {guides?.vertical?.map((worldX) => {
        const point = toScreen(worldX, 0)
        return (
          <line
            key={`guide-x-${worldX}`}
            className="plan-guide"
            x1={point.x}
            y1={0}
            x2={point.x}
            y2={canvasRect.height}
          />
        )
      })}
      {guides?.horizontal?.map((worldZ) => {
        const point = toScreen(0, worldZ)
        return (
          <line
            key={`guide-z-${worldZ}`}
            className="plan-guide"
            x1={0}
            y1={point.y}
            x2={canvasRect.width}
            y2={point.y}
          />
        )
      })}
    </svg>
  )
}

function DoorGeometry({ room, door, scale, toScreen }) {
  const width = door.width * scale
  const horizontal = door.wall === 'north' || door.wall === 'south'
  const alongCenter = horizontal
    ? room.x + room.width / 2 + door.offset
    : room.z + room.depth / 2 + door.offset
  const start = alongCenter - door.width / 2
  const end = alongCenter + door.width / 2

  if (horizontal) {
    const wallZ = door.wall === 'north' ? room.z : room.z + room.depth
    const startPoint = toScreen(start, wallZ)
    const endPoint = toScreen(end, wallZ)
    const inward = door.wall === 'north' ? 1 : -1
    const hingeX = startPoint.x
    const sweep = door.wall === 'north' ? 1 : 0

    return (
      <g className="plan-door">
        <line
          className="plan-opening"
          x1={startPoint.x}
          y1={startPoint.y}
          x2={endPoint.x}
          y2={endPoint.y}
        />
        <path
          className="plan-door-swing"
          d={`M ${endPoint.x} ${endPoint.y} A ${width} ${width} 0 0 ${sweep} ${hingeX} ${startPoint.y + inward * width}`}
        />
        <line
          className="plan-door-leaf"
          x1={hingeX}
          y1={startPoint.y}
          x2={hingeX}
          y2={startPoint.y + inward * width}
        />
      </g>
    )
  }

  const wallX = door.wall === 'west' ? room.x : room.x + room.width
  const startPoint = toScreen(wallX, start)
  const endPoint = toScreen(wallX, end)
  const inward = door.wall === 'west' ? 1 : -1
  const hingeY = startPoint.y
  const sweep = door.wall === 'west' ? 0 : 1

  return (
    <g className="plan-door">
      <line
        className="plan-opening"
        x1={startPoint.x}
        y1={startPoint.y}
        x2={endPoint.x}
        y2={endPoint.y}
      />
      <path
        className="plan-door-swing"
        d={`M ${startPoint.x} ${endPoint.y} A ${width} ${width} 0 0 ${sweep} ${startPoint.x + inward * width} ${hingeY}`}
      />
      <line
        className="plan-door-leaf"
        x1={startPoint.x}
        y1={hingeY}
        x2={startPoint.x + inward * width}
        y2={hingeY}
      />
    </g>
  )
}

function WindowGeometry({ room, window: roomWindow, toScreen }) {
  const horizontal = roomWindow.wall === 'north' || roomWindow.wall === 'south'
  const alongCenter = horizontal
    ? room.x + room.width / 2 + roomWindow.offset
    : room.z + room.depth / 2 + roomWindow.offset
  const start = alongCenter - roomWindow.width / 2
  const end = alongCenter + roomWindow.width / 2
  const wallPosition = horizontal
    ? (roomWindow.wall === 'north' ? room.z : room.z + room.depth)
    : (roomWindow.wall === 'west' ? room.x : room.x + room.width)
  const startPoint = horizontal ? toScreen(start, wallPosition) : toScreen(wallPosition, start)
  const endPoint = horizontal ? toScreen(end, wallPosition) : toScreen(wallPosition, end)

  return (
    <g className="plan-window">
      <line
        className="plan-opening"
        x1={startPoint.x}
        y1={startPoint.y}
        x2={endPoint.x}
        y2={endPoint.y}
      />
      <line
        className="plan-window-frame"
        x1={startPoint.x}
        y1={startPoint.y}
        x2={endPoint.x}
        y2={endPoint.y}
      />
      <line
        className="plan-window-glass"
        x1={startPoint.x}
        y1={startPoint.y}
        x2={endPoint.x}
        y2={endPoint.y}
      />
      {horizontal ? (
        <>
          <line className="plan-window-jamb" x1={startPoint.x} y1={startPoint.y - 4} x2={startPoint.x} y2={startPoint.y + 4} />
          <line className="plan-window-jamb" x1={endPoint.x} y1={endPoint.y - 4} x2={endPoint.x} y2={endPoint.y + 4} />
        </>
      ) : (
        <>
          <line className="plan-window-jamb" x1={startPoint.x - 4} y1={startPoint.y} x2={startPoint.x + 4} y2={startPoint.y} />
          <line className="plan-window-jamb" x1={endPoint.x - 4} y1={endPoint.y} x2={endPoint.x + 4} y2={endPoint.y} />
        </>
      )}
      <title>
        Window: {roomWindow.width.toFixed(1)}m wide, {roomWindow.height.toFixed(1)}m tall
      </title>
    </g>
  )
}