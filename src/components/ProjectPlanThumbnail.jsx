// Mini floor-plan preview used on dashboard project cards.
import { resolveRoomColor } from '@/config/roomTypes'

export default function ProjectPlanThumbnail({ rooms, className = '' }) {
  if (!Array.isArray(rooms) || rooms.length === 0) {
    return null
  }

  const minX = Math.min(...rooms.map((room) => room.x))
  const minZ = Math.min(...rooms.map((room) => room.z))
  const maxX = Math.max(...rooms.map((room) => room.x + room.width))
  const maxZ = Math.max(...rooms.map((room) => room.z + room.depth))
  const padding = Math.max(0.4, Math.max(maxX - minX, maxZ - minZ) * 0.06)

  return (
    <svg
      className={`project-plan-thumbnail ${className}`.trim()}
      viewBox={`${minX - padding} ${minZ - padding} ${maxX - minX + padding * 2} ${maxZ - minZ + padding * 2}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      {rooms.map((room) => (
        <g key={room.id} style={{ '--room-color': resolveRoomColor(room) }}>
          <rect
            className="project-plan-thumbnail-room"
            x={room.x}
            y={room.z}
            width={room.width}
            height={room.depth}
            rx={Math.min(room.width, room.depth) * 0.04}
            strokeWidth={Math.max(0.06, room.wallThickness ?? 0.15)}
          />
          {(room.doors ?? []).map((door) => (
            <ThumbnailDoor key={door.id} room={room} door={door} />
          ))}
        </g>
      ))}
    </svg>
  )
}

function ThumbnailDoor({ room, door }) {
  const horizontal = door.wall === 'north' || door.wall === 'south'
  const alongCenter = horizontal
    ? room.x + room.width / 2 + door.offset
    : room.z + room.depth / 2 + door.offset
  const start = alongCenter - door.width / 2
  const end = alongCenter + door.width / 2

  if (horizontal) {
    const z = door.wall === 'north' ? room.z : room.z + room.depth
    const inward = door.wall === 'north' ? 1 : -1
    return (
      <path
        className="project-plan-thumbnail-door"
        d={`M ${end} ${z} A ${door.width} ${door.width} 0 0 ${door.wall === 'north' ? 1 : 0} ${start} ${z + inward * door.width}`}
      />
    )
  }

  const x = door.wall === 'west' ? room.x : room.x + room.width
  const inward = door.wall === 'west' ? 1 : -1
  return (
    <path
      className="project-plan-thumbnail-door"
      d={`M ${x} ${end} A ${door.width} ${door.width} 0 0 ${door.wall === 'west' ? 0 : 1} ${x + inward * door.width} ${start}`}
    />
  )
}