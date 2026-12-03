import { resolveRoomColor } from '@/config/roomTypes'
import { getRoomPolygon } from '@store/useSceneStore'
import { getPolygonBounds } from '@utils/roomGeometry'
import { getOpeningGeometry } from '@utils/roomOpenings'

export default function ProjectPlanThumbnail({ rooms, className = '' }) {
  if (!Array.isArray(rooms) || rooms.length === 0) return null

  const outlines = rooms.map(room => ({ room, polygon: getRoomPolygon(room) }))
  const bounds = outlines.map(({ polygon }) => getPolygonBounds(polygon))
  const minX = Math.min(...bounds.map(box => box.minX))
  const minZ = Math.min(...bounds.map(box => box.minZ))
  const maxX = Math.max(...bounds.map(box => box.maxX))
  const maxZ = Math.max(...bounds.map(box => box.maxZ))
  const padding = Math.max(0.4, Math.max(maxX - minX, maxZ - minZ) * 0.06)

  return (
    <svg
      className={`project-plan-thumbnail ${className}`.trim()}
      viewBox={`${minX - padding} ${minZ - padding} ${maxX - minX + padding * 2} ${maxZ - minZ + padding * 2}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      {outlines.map(({ room, polygon }) => (
        <g key={room.id} style={{ '--room-color': resolveRoomColor(room) }}>
          <polygon
            className="project-plan-thumbnail-room"
            points={polygon.map(point => point.join(',')).join(' ')}
            strokeWidth={Math.max(0.06, room.wallThickness ?? 0.15)}
          />
          {(room.doors ?? []).flatMap(door => getOpeningGeometry(door, polygon).runs.map((run, index) => {
            const { start, end, edge, width } = run
            const swingX = start[0] + edge.nx * width
            const swingZ = start[1] + edge.nz * width
            const cross = (end[0] - start[0]) * edge.nz - (end[1] - start[1]) * edge.nx
            return (
              <path
                key={`${door.id}-${index}`}
                className="project-plan-thumbnail-door"
                d={`M ${end[0]} ${end[1]} A ${width} ${width} 0 0 ${cross >= 0 ? 1 : 0} ${swingX} ${swingZ}`}
              />
            )
          }))}
        </g>
      ))}
    </svg>
  )
}
