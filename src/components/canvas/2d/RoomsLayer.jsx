// Render rooms and resize handles.
import {
  Archive,
  Bath,
  BedDouble,
  Briefcase,
  CookingPot,
  DoorOpen,
  Shapes,
  Sofa,
  Utensils,
} from 'lucide-react'
import {
  DEFAULT_ROOM_TYPE,
  ROOM_TYPES,
  isRoomType,
  resolveRoomColor,
} from '@/config/roomTypes'
import { getRoomMetrics } from '@utils/floorMap'

const RESIZE_HANDLES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

const ROOM_ICONS = {
  living: Sofa,
  bedroom: BedDouble,
  kitchen: CookingPot,
  bathroom: Bath,
  dining: Utensils,
  office: Briefcase,
  hallway: DoorOpen,
  storage: Archive,
  other: Shapes,
}

export default function RoomsLayer({
  rooms,
  selectedRoomId,
  canvasRect,
  pixelsPerMeter,
  view,
  toScreenFromWorld,
  showResizeHandles = true,
  onSelectRoom,
  onBeginDrag,
  onBeginResize,
}) {
  return rooms.map((room) => {
    if (!canvasRect) {
      return null
    }

    const topLeft = toScreenFromWorld({ x: room.x, z: room.z }, canvasRect, pixelsPerMeter, view)
    const type = isRoomType(room.type) ? room.type : DEFAULT_ROOM_TYPE
    const Icon = ROOM_ICONS[type]
    const hasNotes = typeof room.notes === 'string' && room.notes.trim().length > 0
    const { area, perimeter } = getRoomMetrics(room)

    return (
      <button
        key={room.id}
        type="button"
        className={`room-rect ${room.id === selectedRoomId ? 'selected' : ''}`}
        style={{
          left: `${topLeft.x}px`,
          top: `${topLeft.y}px`,
          width: `${room.width * pixelsPerMeter * view.zoom}px`,
          height: `${room.depth * pixelsPerMeter * view.zoom}px`,
          '--room-color': resolveRoomColor(room),
        }}
        data-room-type={type}
        data-has-notes={hasNotes ? 'true' : undefined}
        aria-pressed={room.id === selectedRoomId}
        aria-label={`Select ${room.name} (${ROOM_TYPES[type].label}), ${room.width.toFixed(1)} by ${room.depth.toFixed(1)} metres, ${area.toFixed(1)} square metres, ${perimeter.toFixed(1)} metre perimeter${hasNotes ? ', has notes' : ''}`}
        onClick={(event) => {
          event.stopPropagation()
          onSelectRoom(room.id)
        }}
        onPointerDown={(event) => onBeginDrag(event, room)}
        title={`${room.name} · ${ROOM_TYPES[type].label}: ${room.width.toFixed(1)}m x ${room.depth.toFixed(1)}m · ${area.toFixed(1)} m² · ${perimeter.toFixed(1)}m perimeter`}
      >
        <span className="room-rect-name">
          <Icon size={12} aria-hidden="true" />
          {room.name}
        </span>
        <small>
          {room.width.toFixed(1)} × {room.depth.toFixed(1)} m · {area.toFixed(1)} m²
        </small>

        {room.id === selectedRoomId &&
          showResizeHandles &&
          RESIZE_HANDLES.map((handle) => (
            <i
              key={`${room.id}-${handle}`}
              className={`resize-handle resize-${handle}`}
              onPointerDown={(event) => onBeginResize(event, room, handle)}
              aria-hidden="true"
            />
          ))}
      </button>
    )
  })
}
