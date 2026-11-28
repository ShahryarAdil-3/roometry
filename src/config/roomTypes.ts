export type RoomType =
  | 'living'
  | 'bedroom'
  | 'kitchen'
  | 'bathroom'
  | 'dining'
  | 'office'
  | 'hallway'
  | 'storage'
  | 'other'

export interface RoomTypeMeta {
  label: string
  color: string
}

export const DEFAULT_ROOM_TYPE: RoomType = 'other'

export const ROOM_TYPES: Record<RoomType, RoomTypeMeta> = {
  living: { label: 'Living room', color: '#e8d8c3' },
  bedroom: { label: 'Bedroom', color: '#d8e2ef' },
  kitchen: { label: 'Kitchen', color: '#f0e3c8' },
  bathroom: { label: 'Bathroom', color: '#d5e9e6' },
  dining: { label: 'Dining room', color: '#ecdccb' },
  office: { label: 'Office', color: '#dde2d2' },
  hallway: { label: 'Hallway', color: '#e6e1d8' },
  storage: { label: 'Storage', color: '#e0dcd6' },
  other: { label: 'Other', color: '#ece7de' },
}

export const isRoomType = (value: unknown): value is RoomType =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(ROOM_TYPES, value)

export const normalizeRoomColor = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return null
  }

  const normalized = value.trim().toLowerCase()
  return /^#[0-9a-f]{6}$/.test(normalized) ? normalized : null
}

export const resolveRoomColor = (room: { type?: unknown; color?: unknown }) => {
  const type = isRoomType(room.type) ? room.type : DEFAULT_ROOM_TYPE
  return normalizeRoomColor(room.color) ?? ROOM_TYPES[type].color
}