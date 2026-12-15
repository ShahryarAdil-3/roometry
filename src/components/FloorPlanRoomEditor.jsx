// Interactive overlay for correcting detected floor-plan rooms.
//
// Draws the uploaded plan with the detected rectangles on top. Rooms can be
// dragged to move and resized with the bottom-right handle. The component is
// pointer-driven but step 3 of the importer also exposes numeric controls, so
// the workflow stays keyboard accessible.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { moveRoomRect, resizeRoomRect } from '@utils/floorPlanAnalyser'
import { findInteriorPoint, isPointInPolygon } from '@utils/roomGeometry'

const ROOM_FILLS = [
  'rgba(51,89,108,0.24)',
  'rgba(107,142,159,0.22)',
  'rgba(125,154,106,0.22)',
  'rgba(181,118,79,0.22)',
  'rgba(138,106,158,0.22)',
  'rgba(179,155,85,0.22)',
]

const ROOM_STROKES = [
  '#33596c',
  '#6b8e9f',
  '#7d9a6a',
  '#b5764f',
  '#8a6a9e',
  '#b39b55',
]

const MAX_PREVIEW_HEIGHT = 360
const HANDLE_RADIUS = 9

const fontFor = (size) => `600 ${size}px Archivo, system-ui, sans-serif`

const roomOutline = (room) =>
  Array.isArray(room.vertices) && room.vertices.length >= 3
    ? room.vertices
    : [
        [room.x, room.z],
        [room.x + room.width, room.z],
        [room.x + room.width, room.z + room.depth],
        [room.x, room.z + room.depth],
      ]

export default function FloorPlanRoomEditor({
  image,
  rooms,
  pixelsPerMetre,
  planBounds,
  selectedIndex,
  onSelect,
  onRoomChange,
  measuring = false,
  measurePoints = [],
  onMeasurePoint,
}) {
  const canvasRef = useRef(null)
  const containerRef = useRef(null)
  const dragRef = useRef(null)
  const [availableWidth, setAvailableWidth] = useState(560)
  const [hoverMode, setHoverMode] = useState('')

  useEffect(() => {
    const container = containerRef.current
    if (!container) return undefined
    const update = () => setAvailableWidth(Math.max(200, container.clientWidth || 560))
    update()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update)
      return () => window.removeEventListener('resize', update)
    }
    const observer = new ResizeObserver(update)
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  const layout = useMemo(() => {
    if (!image?.naturalWidth) return null
    const aspect = image.naturalWidth / image.naturalHeight
    const displayWidth = Math.min(availableWidth, MAX_PREVIEW_HEIGHT * aspect)
    const displayHeight = displayWidth / aspect
    return { displayWidth, displayHeight }
  }, [availableWidth, image])

  const toMetres = useCallback(
    (event) => {
      const canvas = canvasRef.current
      if (!canvas || !layout || !image) return null
      const rect = canvas.getBoundingClientRect()
      const x = (event.clientX - rect.left) * (image.naturalWidth / rect.width)
      const z = (event.clientY - rect.top) * (image.naturalHeight / rect.height)
      const ppm = pixelsPerMetre || image.naturalWidth / 12
      return { x: x / ppm, z: z / ppm }
    },
    [image, layout, pixelsPerMetre],
  )

  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !image || !layout) return

    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const { displayWidth, displayHeight } = layout
    canvas.width = Math.round(displayWidth * dpr)
    canvas.height = Math.round(displayHeight * dpr)
    canvas.style.width = `${displayWidth}px`
    canvas.style.height = `${displayHeight}px`

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, displayWidth, displayHeight)
    ctx.drawImage(image, 0, 0, displayWidth, displayHeight)

    if (!pixelsPerMetre) return
    const scale = (pixelsPerMetre * displayWidth) / image.naturalWidth

    rooms.forEach((room, index) => {
      const x = room.x * scale
      const z = room.z * scale
      const width = room.width * scale
      const depth = room.depth * scale
      const selected = index === selectedIndex
      const outline = roomOutline(room)

      ctx.fillStyle = ROOM_FILLS[index % ROOM_FILLS.length]
      ctx.strokeStyle = ROOM_STROKES[index % ROOM_STROKES.length]
      ctx.beginPath()
      outline.forEach(([pointX, pointZ], pointIndex) => {
        if (pointIndex === 0) ctx.moveTo(pointX * scale, pointZ * scale)
        else ctx.lineTo(pointX * scale, pointZ * scale)
      })
      ctx.closePath()
      ctx.fill()
      ctx.lineWidth = selected ? 3 : 2
      ctx.setLineDash(selected ? [] : [6, 3])
      ctx.stroke()
      ctx.setLineDash([])

      const label = room.name || `Room ${index + 1}`
      const fontSize = Math.max(11, Math.min(14, width / 7))
      ctx.font = fontFor(fontSize)
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgba(20, 20, 20, 0.55)'
      ctx.fillStyle = '#ffffff'
      // Anchor the label on a point that is actually inside the outline, so a
      // concave room's name does not float in the notch or outside the room.
      const [anchorX, anchorZ] = findInteriorPoint(outline)
      const textWidth = ctx.measureText(label).width
      const textX = Math.max(4, Math.min(displayWidth - textWidth - 4, anchorX * scale - textWidth / 2))
      const textY = Math.max(fontSize + 2, Math.min(displayHeight - 4, anchorZ * scale + fontSize / 3))
      ctx.strokeText(label, textX, textY)
      ctx.fillText(label, textX, textY)

      if (selected) {
        ctx.fillStyle = '#ffffff'
        ctx.strokeStyle = ROOM_STROKES[index % ROOM_STROKES.length]
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.rect(x + width - HANDLE_RADIUS, z + depth - HANDLE_RADIUS, HANDLE_RADIUS, HANDLE_RADIUS)
        ctx.fill()
        ctx.stroke()
      }
    })

    if (measurePoints.length) {
      const points = measurePoints.map((point) => ({
        x: point.x * scale,
        z: point.z * scale,
      }))
      ctx.strokeStyle = '#22c55e'
      ctx.fillStyle = '#22c55e'
      ctx.lineWidth = 2
      if (points.length === 2) {
        ctx.beginPath()
        ctx.moveTo(points[0].x, points[0].z)
        ctx.lineTo(points[1].x, points[1].z)
        ctx.stroke()
      }
      for (const point of points) {
        ctx.beginPath()
        ctx.arc(point.x, point.z, 4, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }, [image, layout, measurePoints, pixelsPerMetre, rooms, selectedIndex])

  useEffect(() => {
    draw()
  }, [draw])

  const hitTest = useCallback(
    (point) => {
      const scale = pixelsPerMetre && image
        ? (pixelsPerMetre * (layout?.displayWidth ?? 0)) / image.naturalWidth
        : 1
      const tolerance = HANDLE_RADIUS / Math.max(scale, 0.001)

      if (selectedIndex >= 0 && rooms[selectedIndex]) {
        const room = rooms[selectedIndex]
        const nearX = Math.abs(point.x - (room.x + room.width)) <= tolerance
        const nearZ = Math.abs(point.z - (room.z + room.depth)) <= tolerance
        if (nearX && nearZ) {
          return { index: selectedIndex, mode: 'resize' }
        }
      }

      for (let index = rooms.length - 1; index >= 0; index -= 1) {
        const room = rooms[index]
        const inside = Array.isArray(room.vertices) && room.vertices.length >= 3
          ? isPointInPolygon(point.x, point.z, room.vertices)
          : point.x >= room.x && point.x <= room.x + room.width &&
            point.z >= room.z && point.z <= room.z + room.depth
        if (inside) {
          return { index, mode: 'move' }
        }
      }
      return null
    },
    [image, layout, pixelsPerMetre, rooms, selectedIndex],
  )

  const handlePointerDown = (event) => {
    if (event.button !== 0) return
    const point = toMetres(event)
    if (!point) return

    if (measuring) {
      onMeasurePoint?.(point)
      return
    }

    const hit = hitTest(point)
    if (!hit) {
      onSelect(-1)
      return
    }

    onSelect(hit.index)
    const room = rooms[hit.index]
    dragRef.current = {
      mode: hit.mode,
      index: hit.index,
      start: point,
      origin: room,
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
    event.preventDefault()
  }

  const handlePointerMove = (event) => {
    const point = toMetres(event)
    if (!point) return

    if (!dragRef.current) {
      if (!measuring) {
        const hit = hitTest(point)
        setHoverMode(hit ? hit.mode : '')
      }
      return
    }

    const drag = dragRef.current
    const deltaX = point.x - drag.start.x
    const deltaZ = point.z - drag.start.z

    if (drag.mode === 'move') {
      onRoomChange(drag.index, moveRoomRect(drag.origin, deltaX, deltaZ, planBounds))
    } else {
      onRoomChange(
        drag.index,
        resizeRoomRect(
          drag.origin,
          point.x - drag.origin.x,
          point.z - drag.origin.z,
          planBounds,
        ),
      )
    }
  }

  const endDrag = () => {
    dragRef.current = null
  }

  if (!image || !layout) return null

  const cursor = measuring ? 'crosshair' : hoverMode === 'resize' ? 'nwse-resize' : hoverMode ? 'grab' : 'default'

  return (
    <div ref={containerRef} className="fimp-room-editor-wrap">
      <canvas
        ref={canvasRef}
        className="fimp-preview-canvas fimp-room-editor"
        style={{ cursor, touchAction: 'none' }}
        role="img"
        aria-label="Detected rooms editor. Drag rooms to move them, or drag the corner handle to resize."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={() => { if (!dragRef.current) setHoverMode('') }}
      />
    </div>
  )
}
