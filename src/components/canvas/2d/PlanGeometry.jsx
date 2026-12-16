// SVG geometry for room outlines, doors, windows and alignment guides.
import { getRoomPolygon, useSceneStore } from '@store/useSceneStore'
import { resolveRoomColor } from '@/config/roomTypes'
import { useAssetCatalog } from '@hooks/useAssetCatalog'
import { isLocalAssetPath } from '@utils/materialLibrary'
import { getPolygonBounds } from '@utils/roomGeometry'
import { buildRoomEdges, getOpeningGeometry } from '@utils/roomOpenings'
import { toScreenFromWorld } from '@utils/floorMap'

const clampWidth = (value) => Math.max(1, value)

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
  const floor = useSceneStore((state) => state.floor)
  const { items: materialItems } = useAssetCatalog('materials', Boolean(floor.materialId))
  if (!canvasRect) {
    return null
  }

  const scale = pixelsPerMeter * view.zoom
  const toScreen = (x, z) => toScreenFromWorld({ x, z }, canvasRect, pixelsPerMeter, view)
  // The SVG pattern uses the same physical tile extent as the 3D floor and is
  // painted into the real polygon points, so concave rooms never show a
  // rectangular bounding-box patch.
  const floorEntry = floor.materialId && materialItems.find((item) => item.id === floor.materialId)
  const tile = Array.isArray(floorEntry?.tileSize) && floorEntry.tileSize.length === 2 &&
    floorEntry.tileSize.every((value) => Number.isFinite(value) && value > 0) ? floorEntry.tileSize : [1, 1]
  const userScale = Number.isFinite(floor.textureScale) && floor.textureScale > 0 ? floor.textureScale : 1
  const rotation = Number.isFinite(floor.textureRotation) ? floor.textureRotation : 0
  const albedo = floorEntry && isLocalAssetPath(floorEntry.albedo) ? floorEntry.albedo : null
  const patternWidth = tile[0] * userScale * scale
  const patternHeight = tile[1] * userScale * scale
  const patternId = `plan-floor-pattern-${String(floor.materialId).replace(/[^A-Za-z0-9_-]/g, '-')}-${Math.round(scale * 100)}-${Math.round(patternWidth)}-${Math.round(patternHeight)}-${Math.round(rotation)}`

  return (
    <svg
      className="plan-geometry"
      width="100%"
      height="100%"
      role="group"
      aria-label="Room outlines and corners"
    >
      {albedo && patternWidth > 0 && patternHeight > 0 && (
        <defs>
          <pattern
            id={patternId}
            patternUnits="userSpaceOnUse"
            width={patternWidth}
            height={patternHeight}
            patternTransform={rotation ? `rotate(${rotation})` : undefined}
          >
            <image href={albedo} width={patternWidth} height={patternHeight} preserveAspectRatio="none" />
          </pattern>
        </defs>
      )}
      {rooms.map((room) => {
        const vertices = getRoomPolygon(room)
        const points = vertices.map(([x, z]) => toScreen(x, z))
        const bounds = getPolygonBounds(vertices)
        const wallStroke = clampWidth(room.wallThickness * scale)
        const selected = room.id === selectedRoomId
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
            {albedo && patternWidth > 0 && patternHeight > 0 && (
              <polygon
                className="plan-floor-pattern"
                points={signature}
                fill={`url(#${patternId})`}
                stroke="none"
                pointerEvents="none"
                aria-hidden="true"
              />
            )}

            <PolygonOpenings room={room} vertices={vertices} scale={scale} toScreen={toScreen} />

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
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            event.stopPropagation()
                            onAddVertex?.(room, index)
                          }
                        }}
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
  const edges = buildRoomEdges(vertices)

  return (
    <>
      {room.doors.flatMap((door) => getOpeningGeometry(door, vertices, edges).runs.map((run, index) => {
        const { edge, start, end } = run
        const startPoint = toScreen(...start)
        const endPoint = toScreen(...end)
        const widthPx = run.width * scale
        const swingEnd = {
          x: startPoint.x + edge.nx * widthPx,
          y: startPoint.y + edge.nz * widthPx,
        }
        const cross =
          (endPoint.x - startPoint.x) * (swingEnd.y - startPoint.y) -
          (endPoint.y - startPoint.y) * (swingEnd.x - startPoint.x)

        return (
          <g className="plan-door" key={`${door.id}-${index}`}>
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
      }))}

      {room.windows.flatMap((roomWindow) => getOpeningGeometry(roomWindow, vertices, edges).runs.map((run, index) => {
        const { edge, start, end } = run
        const startPoint = toScreen(...start)
        const endPoint = toScreen(...end)

        return (
          <g className="plan-window" key={`${roomWindow.id}-${index}`}>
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
      }))}
    </>
  )
}
