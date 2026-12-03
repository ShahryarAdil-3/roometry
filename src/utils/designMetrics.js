// Live design metrics: floor area, wall length and a simple cost estimate.
//
// Costs are deliberately simple for a study estimate: floor area times a
// per-square-metre rate plus wall perimeter times a per-metre rate. Furnishing
// and labour are left to the user by tuning the two rates.

import { getPolygonArea, getPolygonPerimeter } from './roomGeometry'

export const DEFAULT_DESIGN_METRICS = {
  currency: '£',
  floorRate: 120,
  wallRate: 85,
}

/**
 * @typedef {{ currency?: string, floorRate?: number, wallRate?: number }} DesignRates
 */

const nonNegative = (value, fallback) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : fallback

/**
 * Metrics for one room outline (vertices in metres).
 * @param {[number, number][]} [vertices]
 * @param {DesignRates} [rates]
 */
export const getRoomMetrics = (vertices, rates = DEFAULT_DESIGN_METRICS) => {
  const polygon = Array.isArray(vertices) ? vertices : []
  const area = getPolygonArea(polygon)
  const wallLength = getPolygonPerimeter(polygon)
  const floorRate = nonNegative(rates?.floorRate, DEFAULT_DESIGN_METRICS.floorRate)
  const wallRate = nonNegative(rates?.wallRate, DEFAULT_DESIGN_METRICS.wallRate)

  return {
    area,
    wallLength,
    floorCost: area * floorRate,
    wallCost: wallLength * wallRate,
    cost: area * floorRate + wallLength * wallRate,
  }
}

/** Adds up a list of room metric objects. */
export const sumRoomMetrics = (entries) =>
  (Array.isArray(entries) ? entries : []).reduce(
    (total, entry) => ({
      area: total.area + (entry?.area ?? 0),
      wallLength: total.wallLength + (entry?.wallLength ?? 0),
      floorCost: total.floorCost + (entry?.floorCost ?? 0),
      wallCost: total.wallCost + (entry?.wallCost ?? 0),
      cost: total.cost + (entry?.cost ?? 0),
      rooms: total.rooms + 1,
    }),
    { area: 0, wallLength: 0, floorCost: 0, wallCost: 0, cost: 0, rooms: 0 },
  )

/** Rounds a measure for display and drops a trailing ".0". */
export const formatMeasure = (value, digits = 1) => {
  const safe = typeof value === 'number' && Number.isFinite(value) ? value : 0
  return String(Number(safe.toFixed(digits)))
}

/**
 * Formats an amount with the user's currency text. Symbols and one-letter
 * prefixes attach directly ("£9,270"); longer codes get a space ("USD 9,270").
 */
export const formatMoney = (amount, currency = DEFAULT_DESIGN_METRICS.currency) => {
  const safe = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0
  const prefix = typeof currency === 'string' ? currency.trim().slice(0, 4) : ''
  const number = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }).format(safe)
  if (!prefix) {
    return number
  }

  return `${prefix}${prefix.length > 2 ? ' ' : ''}${number}`
}
