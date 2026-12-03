// Draggable furniture footprints on the 2D plan.
import { useCallback, useEffect, useRef, useState } from 'react'
import { getRoomPolygon, useSceneStore } from '@store/useSceneStore'
import {
  clampFootprintToPolygon,
  getPolygonBounds,
  isAxisAlignedRectangle,
  translatePolygon,
} from '@utils/roomGeometry'
import { roundToStep, toScreenFromWorld, toWorldFromScreen } from '@utils/floorMap'

export default function FurnitureFootprints({
  furniture,
  rooms,
  selectedFurnitureId,
  canvasRect,
  pixelsPerMeter,
  view,
  snapStep,
  onSelect,
}) {
  const updateFurniture = useSceneStore((state) => state.updateFurniture)
  const dragRef = useRef(null)
  const [draggingId, setDraggingId] = useState(null)

  const endDrag = useCallback(() => {
    dragRef.current = null
    setDraggingId(null)
  }, [])

  useEffect(() => {
    if (!draggingId) {
      return undefined
    }

    const onMove = (event) => {
      const drag = dragRef.current
      if (!drag || !canvasRect) {
        return
      }

      const point = toWorldFromScreen(
        { x: event.clientX, y: event.clientY },
        canvasRect,
        pixelsPerMeter,
        view,
      )
      const { item, room } = drag
      const polygon = getRoomPolygon(room)
      const bounds = getPolygonBounds(polygon)
      const localX = point.x - bounds.centerX
      const localZ = point.z - bounds.centerZ
      const halfX = Math.max(0.05, (item.scale?.[0] ?? 1) * 0.5)
      const halfZ = Math.max(0.05, (item.scale?.[2] ?? 1) * 0.5)
      const angle = item.rotation?.[1] ?? 0

      let nextX
      let nextZ

      if (isAxisAlignedRectangle(polygon)) {
        const cos = Math.abs(Math.cos(angle))
        const sin = Math.abs(Math.sin(angle))
        const extentX = cos * halfX + sin * halfZ
        const extentZ = sin * halfX + cos * halfZ
        const margin = 0.02
        const minX = -bounds.width / 2 + extentX + margin
        const maxX = bounds.width / 2 - extentX - margin
        const minZ = -bounds.depth / 2 + extentZ + margin
        const maxZ = bounds.depth / 2 - extentZ - margin

        nextX = roundToStep(
          Math.min(Math.max(localX, Math.min(minX, maxX)), Math.max(minX, maxX)),
          snapStep,
        )
        nextZ = roundToStep(
          Math.min(Math.max(localZ, Math.min(minZ, maxZ)), Math.max(minZ, maxZ)),
          snapStep,
        )
      } else {
        const localPolygon = translatePolygon(polygon, -bounds.centerX, -bounds.centerZ)
        const target = [roundToStep(localX, snapStep), roundToStep(localZ, snapStep)]
        const [clampedX, clampedZ] = clampFootprintToPolygon(
          target,
          halfX,
          halfZ,
          angle,
          localPolygon,
          [item.position[0], item.position[2]],
        )
        nextX = clampedX
        nextZ = clampedZ
      }

      if (
        Math.abs(nextX - item.position[0]) > 0.001 ||
        Math.abs(nextZ - item.position[2]) > 0.001
      ) {
        const nextPosition = [nextX, item.position[1], nextZ]
        drag.item = { ...item, position: nextPosition }
        updateFurniture(item.id, { position: nextPosition })
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', endDrag)
    window.addEventListener('pointercancel', endDrag)

    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
    }
  }, [canvasRect, draggingId, endDrag, pixelsPerMeter, snapStep, updateFurniture, view])

  if (!canvasRect) {
    return null
  }

  const scale = pixelsPerMeter * view.zoom
  const roomById = new Map(rooms.map((room) => [room.id, room]))

  return furniture.map((item) => {
    const room = item.roomId ? roomById.get(item.roomId) : null
    if (!room) {
      return null
    }

    const centerX = room.x + room.width / 2 + item.position[0]
    const centerZ = room.z + room.depth / 2 + item.position[2]
    const center = toScreenFromWorld({ x: centerX, z: centerZ }, canvasRect, pixelsPerMeter, view)
    const width = Math.max(8, (item.scale?.[0] ?? 1) * scale)
    const depth = Math.max(8, (item.scale?.[2] ?? 1) * scale)
    const rotation = ((item.rotation?.[1] ?? 0) * 180) / Math.PI
    const selected = item.id === selectedFurnitureId
    const label = item.label ?? item.type.replaceAll('-', ' ')

    return (
      <button
        key={item.id}
        type="button"
        className={`furniture-footprint ${selected ? 'selected' : ''} ${draggingId === item.id ? 'dragging' : ''}`}
        style={{
          left: `${center.x}px`,
          top: `${center.y}px`,
          width: `${width}px`,
          height: `${depth}px`,
          transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
        }}
        aria-pressed={selected}
        aria-label={`Furniture: ${label} in ${room.name}`}
        title={`${label} · ${(item.scale?.[0] ?? 1).toFixed(1)}m × ${(item.scale?.[2] ?? 1).toFixed(1)}m`}
        onPointerDown={(event) => {
          if (event.button !== 0) {
            return
          }
          event.stopPropagation()
          event.preventDefault()
          event.currentTarget.setPointerCapture?.(event.pointerId)
          onSelect(item.id)
          dragRef.current = { item, room }
          setDraggingId(item.id)
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <span style={{ transform: `rotate(${-rotation}deg)` }}>{label}</span>
      </button>
    )
  })
}