// Builds a print-ready SVG of the 2D plan and downloads it as SVG or PNG.
import { resolveRoomColor } from '@/config/roomTypes'
import { getRoomMetrics } from '@utils/floorMap'
import { getRoomPolygon } from '@store/useSceneStore'
import { getPolygonBounds } from '@utils/roomGeometry'
import { buildRoomEdges, getOpeningGeometry } from '@utils/roomOpenings'

const PAPER = '#fbf8f1'
const INK = '#3f332a'
const INK_MUTED = '#7d6c5d'
const DOOR = '#a9703f'
const WINDOW = '#4f7fa3'
const FURNITURE_FILL = '#f1e9dd'
const FURNITURE_STROKE = '#a08c74'
const OPENING_STROKE = 0.18
const PNG_MAX_SIDE = 2400

const round = (value) => Math.round(value * 1000) / 1000
const meters = (value) => Number(round(value)).toFixed(1)

const escapeXml = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')

const mixHex = (hex, target, ratio) => {
  const parse = (value) => {
    const normalized = String(value).replace('#', '')
    if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
      return [236, 231, 222]
    }
    return [0, 2, 4].map((offset) => parseInt(normalized.slice(offset, offset + 2), 16))
  }

  const source = parse(hex)
  const destination = parse(target)
  const channel = (index) =>
    Math.round(source[index] + (destination[index] - source[index]) * ratio)
      .toString(16)
      .padStart(2, '0')

  return `#${channel(0)}${channel(1)}${channel(2)}`
}

const line = (x1, y1, x2, y2, stroke, width) =>
  `<line x1="${round(x1)}" y1="${round(y1)}" x2="${round(x2)}" y2="${round(y2)}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="butt"/>`

function doorMarkup(run) {
  const { start, end, width, edge } = run
  const swingX = start[0] + edge.nx * width
  const swingZ = start[1] + edge.nz * width
  const cross = (end[0] - start[0]) * edge.nz - (end[1] - start[1]) * edge.nx

  return `<g class="plan-export-door">
    ${line(...start, ...end, PAPER, OPENING_STROKE)}
    <path d="M ${round(end[0])} ${round(end[1])} A ${round(width)} ${round(width)} 0 0 ${cross >= 0 ? 1 : 0} ${round(swingX)} ${round(swingZ)}" fill="none" stroke="${DOOR}" stroke-width="0.035"/>
    ${line(...start, swingX, swingZ, DOOR, 0.035)}
  </g>`
}

function windowMarkup(run, roomWindow) {
  const { start, end, edge } = run
  const jamb = 0.07
  const jambs = [start, end].map(([x, z]) =>
    line(x - edge.nx * jamb, z - edge.nz * jamb, x + edge.nx * jamb, z + edge.nz * jamb, WINDOW, 0.035),
  ).join('')

  return `<g class="plan-export-window">
    ${line(...start, ...end, PAPER, OPENING_STROKE)}
    ${line(...start, ...end, WINDOW, 0.11)}
    ${line(...start, ...end, PAPER, 0.03)}
    ${jambs}
    <title>${escapeXml(`Window: ${meters(roomWindow.width)}m wide, ${meters(roomWindow.height)}m tall`)}</title>
  </g>`
}

function furnitureMarkup(item, room) {
  const width = Math.max(0.2, item.scale?.[0] ?? 1)
  const depth = Math.max(0.2, item.scale?.[2] ?? 1)
  const bounds = getPolygonBounds(getRoomPolygon(room))
  const centerX = bounds.centerX + item.position[0]
  const centerZ = bounds.centerZ + item.position[2]
  // SVG's positive angle turns toward +Z; Three's positive Y yaw turns toward -Z.
  const degrees = round(-((item.rotation?.[1] ?? 0) * 180) / Math.PI)
  const label = item.type.replaceAll('-', ' ').slice(0, 16)
  const fontSize = Math.min(0.2, Math.max(0.12, Math.min(width, depth) * 0.4))
  const showLabel = Math.min(width, depth) >= 0.45

  return `<g class="plan-export-furniture" transform="translate(${round(centerX)} ${round(centerZ)}) rotate(${degrees})">
    <rect x="${round(-width / 2)}" y="${round(-depth / 2)}" width="${round(width)}" height="${round(depth)}" rx="0.05" fill="${FURNITURE_FILL}" stroke="${FURNITURE_STROKE}" stroke-width="0.03"/>
    ${
      showLabel
        ? `<text transform="rotate(${round(-degrees)})" text-anchor="middle" dominant-baseline="middle" font-family="Segoe UI, Arial, sans-serif" font-size="${round(fontSize)}" fill="${INK_MUTED}">${escapeXml(label)}</text>`
        : ''
    }
  </g>`
}

function roomMarkup(room) {
  const { area } = getRoomMetrics(room)
  const fill = mixHex(resolveRoomColor(room), '#ffffff', 0.3)
  const polygon = getRoomPolygon(room)
  const edges = buildRoomEdges(polygon)
  const { centerX, centerZ, width, depth } = getPolygonBounds(polygon)
  const nameSize = Math.min(0.34, Math.max(0.16, Math.min(width, depth) * 0.075))
  const points = polygon.map(([x, z]) => `${round(x)},${round(z)}`).join(' ')

  return `<g class="plan-export-room">
    <polygon points="${points}" fill="${fill}" stroke="${INK}" stroke-width="${round(Math.max(0.05, room.wallThickness ?? 0.12))}"/>
    ${(room.doors ?? []).flatMap((door) => getOpeningGeometry(door, polygon, edges).runs.map(doorMarkup)).join('')}
    ${(room.windows ?? []).flatMap((roomWindow) => getOpeningGeometry(roomWindow, polygon, edges).runs.map((run) => windowMarkup(run, roomWindow))).join('')}
    <text x="${round(centerX)}" y="${round(centerZ - nameSize * 0.55)}" text-anchor="middle" dominant-baseline="middle" font-family="Georgia, serif" font-weight="600" font-size="${round(nameSize)}" fill="${INK}">${escapeXml(room.name)}</text>
    <text x="${round(centerX)}" y="${round(centerZ + nameSize * 0.65)}" text-anchor="middle" dominant-baseline="middle" font-family="Segoe UI, Arial, sans-serif" font-size="${round(nameSize * 0.62)}" fill="${INK_MUTED}">${meters(width)} × ${meters(depth)} m · ${area.toFixed(1)} m²</text>
  </g>`
}

export const planExportFilename = (projectName, extension) => {
  const base = String(projectName ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  return `${base || 'roometry-plan'}.${extension}`
}

export const buildPlanSvg = ({ rooms, furniture = [], projectName = '', date = new Date() }) => {
  const validRooms = (rooms ?? []).filter(Boolean)
  if (validRooms.length === 0) {
    return null
  }

  const bounds = validRooms.map((room) => getPolygonBounds(getRoomPolygon(room)))
  const minX = Math.min(...bounds.map((box) => box.minX))
  const minZ = Math.min(...bounds.map((box) => box.minZ))
  const maxX = Math.max(...bounds.map((box) => box.maxX))
  const maxZ = Math.max(...bounds.map((box) => box.maxZ))
  const padding = 1.2
  const contentW = maxX - minX + padding * 2
  const contentH = maxZ - minZ + padding * 2
  const sheetW = Math.max(contentW, 12)
  const offsetX = (sheetW - contentW) / 2
  const titleTop = contentH
  const sheetH = titleTop + 1.75

  const titleInset = 0.45
  const titleX = offsetX + titleInset
  const titleRight = offsetX + contentW - titleInset
  const totals = validRooms.reduce(
    (accumulator, room) => {
      const metrics = getRoomMetrics(room)
      accumulator.area += metrics.area
      accumulator.perimeter += metrics.perimeter
      return accumulator
    },
    { area: 0, perimeter: 0 },
  )

  const planFurniture = furniture.filter((item) => validRooms.some((room) => room.id === item.roomId))
  const transform = `translate(${round(offsetX + padding - minX)} ${round(padding - minZ)})`
  const scaleLength = contentW >= 14 ? 5 : contentW >= 7 ? 2 : 1
  const barX = offsetX + 0.4
  const barY = contentH - 0.55
  const northX = offsetX + contentW - 0.9
  const northY = 0.95
  const formattedDate = date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
  const displayName = String(projectName ?? '').trim() || validRooms[0].name || 'Untitled plan'

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${round(sheetW)} ${round(sheetH)}" width="${round(sheetW * 80)}" height="${round(sheetH * 80)}" role="img" aria-label="${escapeXml(`${displayName} — 2D floor plan`)}">
  <title>${escapeXml(`${displayName} — 2D floor plan`)}</title>
  <rect width="${round(sheetW)}" height="${round(sheetH)}" fill="${PAPER}"/>
  <g class="plan-export-content" transform="${transform}">
    ${validRooms.map((room) => roomMarkup(room)).join('')}
    ${planFurniture.map((item) => furnitureMarkup(item, validRooms.find((room) => room.id === item.roomId))).join('')}
  </g>
  <g class="plan-export-north">
    ${line(northX, northY + 0.5, northX, northY - 0.3, INK, 0.03)}
    <path d="M ${round(northX)} ${round(northY - 0.62)} L ${round(northX - 0.16)} ${round(northY - 0.26)} L ${round(northX + 0.16)} ${round(northY - 0.26)} Z" fill="${INK}"/>
    <text x="${round(northX)}" y="${round(northY + 0.82)}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="0.22" fill="${INK}">N</text>
  </g>
  <g class="plan-export-scale">
    <rect x="${round(barX)}" y="${round(barY)}" width="${round(scaleLength / 2)}" height="0.12" fill="${INK}" stroke="${INK}" stroke-width="0.02"/>
    <rect x="${round(barX + scaleLength / 2)}" y="${round(barY)}" width="${round(scaleLength / 2)}" height="0.12" fill="${PAPER}" stroke="${INK}" stroke-width="0.02"/>
    ${line(barX + scaleLength / 2, barY - 0.04, barX + scaleLength / 2, barY + 0.16, INK, 0.02)}
    <text x="${round(barX + scaleLength / 2)}" y="${round(barY - 0.12)}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="0.2" fill="${INK_MUTED}">${scaleLength} m</text>
  </g>
  <g class="plan-export-title">
    ${line(titleX, titleTop, titleRight, titleTop, INK, 0.035)}
    <text x="${round(titleX)}" y="${round(titleTop + 0.62)}" font-family="Georgia, serif" font-size="0.48" fill="${INK}">${escapeXml(displayName)}</text>
    <text x="${round(titleRight)}" y="${round(titleTop + 0.6)}" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="0.2" letter-spacing="0.12" fill="${INK_MUTED}">ROOMETRY</text>
    <text x="${round(titleX)}" y="${round(titleTop + 1.12)}" font-family="Segoe UI, Arial, sans-serif" font-size="0.24" fill="${INK_MUTED}">${validRooms.length} room${validRooms.length === 1 ? '' : 's'} · ${totals.area.toFixed(1)} m² · ${totals.perimeter.toFixed(1)} m perimeter</text>
    <text x="${round(titleRight)}" y="${round(titleTop + 1.12)}" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="0.2" fill="${INK_MUTED}">2D floor plan · ${escapeXml(formattedDate)}</text>
  </g>
</svg>`

  return {
    svg,
    width: sheetW,
    height: sheetH,
    roomCount: validRooms.length,
    area: totals.area,
    perimeter: totals.perimeter,
    suggestedName: planExportFilename(displayName, 'svg'),
  }
}

const triggerDownload = (blob, filename) => {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const downloadPlanSvg = (plan, filename = plan.suggestedName) => {
  triggerDownload(new Blob([plan.svg], { type: 'image/svg+xml;charset=utf-8' }), filename)
}

export const downloadPlanPng = async (plan, filename = plan.suggestedName.replace(/\.svg$/, '.png')) => {
  const url = URL.createObjectURL(new Blob([plan.svg], { type: 'image/svg+xml;charset=utf-8' }))

  try {
    const image = new Image()
    await new Promise((resolve, reject) => {
      image.onload = resolve
      image.onerror = () => reject(new Error('The plan preview could not be rasterized.'))
      image.src = url
    })

    const ratio = Math.min(PNG_MAX_SIDE / plan.width, PNG_MAX_SIDE / plan.height)
    const width = Math.max(320, Math.round(plan.width * ratio))
    const height = Math.max(320, Math.round(plan.height * ratio))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('Canvas 2D is unavailable in this browser.')
    }

    context.fillStyle = PAPER
    context.fillRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)

    const png = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error('PNG encoding failed.'))),
        'image/png',
      )
    })

    triggerDownload(png, filename)
  } finally {
    URL.revokeObjectURL(url)
  }
}