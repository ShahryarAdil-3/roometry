// SVG geometry for room outlines, doors, windows and alignment guides.
import { getRoomPolygon } from '@store/useSceneStore'
import { resolveRoomColor } from '@/config/roomTypes'
import {
  getPolygonBounds,
  getPolygonSignedArea,
  isAxisAlignedRectangle,
} from '@utils/roomGeometry'
import { toScreenFromWorld } from '@utils/floorMap'

const clampWidth = (value) => Math.max(1, value)

const WALL_DIRECTIONS = {
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
}

const buildEdges = (vertices) => {
  const orientation = getPolygonSignedArea(vertices) >= 0 ? 1 : -1

  return vertices.map((start, index) => {
    const end = vertices[(index + 1) % vertices.length]
    const dx = end[0] - start[0]
    const dz = end[1] - start[1]
    const length = Math.hypot(dx, dz) || 1
    const ux = dx / length
    const uz = dz / length

    return {
      index,
      start,
      end,
      length,
      ux,
      uz,
      nx: -uz * orientation,
      nz: ux * orientation,
      midX: (start[0] + end[0]) / 2,
      midZ: (start[1] + end[1]) / 2,
    }
  })
}

const resolveOpeningEdge = (opening, edges) => {
  if (
    Number.isInteger(opening.edgeIndex) &&
    opening.edgeIndex >= 0 &&
    opening.edgeIndex < edges.length
  ) {
    return edges[opening.edgeIndex]
  }

  const direction = WALL_DIRECTIONS[opening.wall] ?? WALL_DIRECTIONS.north
  let best = edges[0]
  let bestDot = Number.NEGATIVE_INFINITY
  for (const edge of edges) {
    const dot = -edge.nx * direction[0] + -edge.nz * direction[1]
    if (dot > bestDot) {
      bestDot = dot
      best = edge
    }
  }
  return best
}

const openingAlongEdge = (opening, edge, room) => {
  if (Number.isInteger(opening.edgeIndex)) {
    return opening.offset
  }

  const halfWidth = room.width / 2
  const halfDepth = room.depth / 2
  const point =
    opening.wall === 'north'
      ? [opening.offset, -halfDepth]
      : opening.wall === 'south'
        ? [opening.offset, halfDepth]
        : opening.wall === 'west'
          ? [-halfWidth, opening.offset]
          : [halfWidth, opening.offset]

  return (point[0] - edge.midX) * edge.ux + (point[1] - edge.midZ) * edge.uz
}

export default function PlanGeometry({
  rooms,
  selectedRoomId,
  selectedVertexIndex,
  reshapeMode,
  canvasRect,
  pixelsPerMeter,
  view,
  guides,
  onSelectRoom,
  onBeginDrag,
  onBeginVertexDrag,
  onSelectVertex,
  onAddVertex,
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
        const vertices = getRoomPolygon(room)
        const points = vertices.map(([x, z]) => toScreen(x, z))
        const bounds = getPolygonBounds(vertices)
        const wallStroke = clampWidth(room.wallThickness * scale)
        const selected = room.id === selectedRoomId
        const rectangular = isAxisAlignedRectangle(vertices)
        const signature = points.map((point) => `${point.x},${point.y}`).join(' ')

        return (
          <g
            key={room.id}
            className={`plan-room ${selected ? 'selected' : ''}`}
            style={{ '--room-color': resolveRoomColor(room) }}
          >
            <polygon
              className="plan-room-fill"
              points={signature}
              strokeWidth={selected ? 2 : wallStroke}
              onPointerDown={(event) => onBeginDrag?.(event, room)}
              onClick={(event) => {
                event.stopPropagation()
                onSelectRoom?.(room.id)
              }}
            />

            {rectangular
              ? room.doors.map((door) => (
                  <DoorGeometry
                    key={door.id}
                    room={room}
                    door={door}
                    scale={scale}
                    toScreen={toScreen}
                  />
                ))
              : <PolygonOpenings room={room} vertices={vertices} scale={scale} toScreen={toScreen} />}

            {rectangular &&
              room.windows.map((window) => (
                <WindowGeometry
                  key={window.id}
                  room={room}
                  window={window}
                  toScreen={toScreen}
                />
              ))}

            {selected && reshapeMode && (
              <g className="plan-vertex-layer">
                {points.map((point, index) => {
                  const next = points[(index + 1) % points.length]
                  const midX = (point.x + next.x) / 2
                  const midY = (point.y + next.y) / 2
                  return (
                    <g key={`add-${room.id}-${index}`}>
                      <circle
                        className="plan-vertex-hit"
                        cx={midX}
                        cy={midY}
                        r={9}
                        aria-hidden="true"
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation()
                          onAddVertex?.(room, index)
                        }}
                      />
                      <circle
                        className="plan-vertex-add"
                        cx={midX}
                        cy={midY}
                        r={3.75}
                        role="button"
                        tabIndex={0}
                        aria-label={`Add corner to ${room.name} between corners ${index + 1} and ${((index + 1) % points.length) + 1}`}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation()
                          onAddVertex?.(room, index)
                        }}
                      />
                    </g>
                  )
                })}
                {points.map((point, index) => {
                  const selectedCorner = selectedVertexIndex === index
                  return (
                    <g key={`vertex-${room.id}-${index}`}>
                      <circle
                        className="plan-vertex-hit"
                        cx={point.x}
                        cy={point.y}
                        r={11}
                        aria-hidden="true"
                        onPointerDown={(event) => onBeginVertexDrag?.(event, room, index)}
                        onClick={(event) => event.stopPropagation()}
                      />
                      <circle
                        className={`plan-vertex ${selectedCorner ? 'selected' : ''}`}
                        cx={point.x}
                        cy={point.y}
                        r={5}
                        role="button"
                        tabIndex={0}
                        aria-label={`Corner ${index + 1} of ${room.name}${selectedCorner ? ', selected' : ''}`}
                        onFocus={() => onSelectVertex?.(room, index)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            onSelectVertex?.(room, index)
                          }
                        }}
                        onPointerDown={(event) => onBeginVertexDrag?.(event, room, index)}
                        onClick={(event) => event.stopPropagation()}
                      />
                    </g>
                  )
                })}
              </g>
            )}

            {/* Keep the bounding box available to assistive tech without
                covering the concave area of the room. */}
            <title>
              {room.name}: {bounds.width.toFixed(1)}m by {bounds.depth.toFixed(1)}m,{' '}
              {vertices.length} corners
            </title>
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

function PolygonOpenings({ room, vertices, scale, toScreen }) {
  const edges = buildEdges(vertices)

  return (
    <>
      {room.doors.map((door) => {
        const edge = resolveOpeningEdge(door, edges)
        const along = openingAlongEdge(door, edge, room)
        const start = {
          x: edge.midX + edge.ux * (along - door.width / 2),
          z: edge.midZ + edge.uz * (along - door.width / 2),
        }
        const end = {
          x: edge.midX + edge.ux * (along + door.width / 2),
          z: edge.midZ + edge.uz * (along + door.width / 2),
        }
        const startPoint = toScreen(start.x, start.z)
        const endPoint = toScreen(end.x, end.z)
        const widthPx = door.width * scale
        const swingEnd = {
          x: startPoint.x + edge.nx * widthPx,
          y: startPoint.y + edge.nz * widthPx,
        }
        const cross =
          (endPoint.x - startPoint.x) * (swingEnd.y - startPoint.y) -
          (endPoint.y - startPoint.y) * (swingEnd.x - startPoint.x)

        return (
          <g className="plan-door" key={door.id}>
            <line
              className="plan-opening"
              x1={startPoint.x}
              y1={startPoint.y}
              x2={endPoint.x}
              y2={endPoint.y}
            />
            <path
              className="plan-door-swing"
              d={`M ${endPoint.x} ${endPoint.y} A ${widthPx} ${widthPx} 0 0 ${cross >= 0 ? 1 : 0} ${swingEnd.x} ${swingEnd.y}`}
            />
            <line
              className="plan-door-leaf"
              x1={startPoint.x}
              y1={startPoint.y}
              x2={swingEnd.x}
              y2={swingEnd.y}
            />
          </g>
        )
      })}

      {room.windows.map((roomWindow) => {
        const edge = resolveOpeningEdge(roomWindow, edges)
        const along = openingAlongEdge(roomWindow, edge, room)
        const start = {
          x: edge.midX + edge.ux * (along - roomWindow.width / 2),
          z: edge.midZ + edge.uz * (along - roomWindow.width / 2),
        }
        const end = {
          x: edge.midX + edge.ux * (along + roomWindow.width / 2),
          z: edge.midZ + edge.uz * (along + roomWindow.width / 2),
        }
        const startPoint = toScreen(start.x, start.z)
        const endPoint = toScreen(end.x, end.z)

        return (
          <g className="plan-window" key={roomWindow.id}>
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
            <line
              className="plan-window-jamb"
              x1={startPoint.x - edge.nx * 4}
              y1={startPoint.y - edge.nz * 4}
              x2={startPoint.x + edge.nx * 4}
              y2={startPoint.y + edge.nz * 4}
            />
            <line
              className="plan-window-jamb"
              x1={endPoint.x - edge.nx * 4}
              y1={endPoint.y - edge.nz * 4}
              x2={endPoint.x + edge.nx * 4}
              y2={endPoint.y + edge.nz * 4}
            />
            <title>
              Window: {roomWindow.width.toFixed(1)}m wide, {roomWindow.height.toFixed(1)}m tall
            </title>
          </g>
        )
      })}
    </>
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
