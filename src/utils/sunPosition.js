// Solar position maths for the sunlight study.
//
// Times are local *solar* time: 12:00 is solar noon, so no longitude or
// time-zone data is needed. The algorithm is the standard NOAA approximation,
// good to a few tenths of a degree for study purposes.

const DEG = Math.PI / 180
const RAD = 180 / Math.PI

export const DEFAULT_SUNLIGHT = {
  enabled: false,
  latitude: 51.5,
  date: '2026-06-21',
  timeMinutes: 720,
  animate: false,
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value)

/** Returns the calendar parts of a YYYY-MM-DD string, or null when invalid. */
export const parseDateParts = (date) => {
  if (typeof date !== 'string') {
    return null
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) {
    return null
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const stamp = Date.UTC(year, month - 1, day)
  const check = new Date(stamp)
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null
  }

  return { year, month, day }
}

/** 1-based day of the year, using UTC so the local time zone cannot shift it. */
export const getDayOfYear = (date) => {
  const parts = parseDateParts(date)
  if (!parts) {
    return getDayOfYear(DEFAULT_SUNLIGHT.date)
  }

  const start = Date.UTC(parts.year, 0, 1)
  const current = Date.UTC(parts.year, parts.month - 1, parts.day)
  return Math.floor((current - start) / 86_400_000) + 1
}

/** Formats minutes after midnight as a 24-hour clock string. */
export const formatClock = (timeMinutes) => {
  const minutes = Math.round(clamp(isFiniteNumber(timeMinutes) ? timeMinutes : 0, 0, 1439))
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return `${String(hours).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

/**
 * Solar elevation and azimuth for a location and moment.
 *
 * Azimuth is measured clockwise from north (0 = north, 90 = east,
 * 180 = south, 270 = west), matching the plan's north = -Z convention.
 */
export const getSunPosition = ({
  latitude = DEFAULT_SUNLIGHT.latitude,
  date = DEFAULT_SUNLIGHT.date,
  timeMinutes = DEFAULT_SUNLIGHT.timeMinutes,
} = {}) => {
  const lat = clamp(isFiniteNumber(latitude) ? latitude : DEFAULT_SUNLIGHT.latitude, -90, 90)
  const minutes = clamp(isFiniteNumber(timeMinutes) ? timeMinutes : DEFAULT_SUNLIGHT.timeMinutes, 0, 1439)
  const dayOfYear = getDayOfYear(date)

  // Fractional year (radians), NOAA solar calculations.
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (minutes / 60 - 12) / 24)

  // Equation of time in minutes.
  const equationOfTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma))

  // Solar declination in radians.
  const declination =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma)

  // Hour angle: 0 at solar noon, negative in the morning.
  const hourAngle = (minutes + equationOfTime) / 4 - 180

  const latRad = clamp(lat, -89.5, 89.5) * DEG
  const hourRad = hourAngle * DEG
  const cosZenith =
    Math.sin(latRad) * Math.sin(declination) +
    Math.cos(latRad) * Math.cos(declination) * Math.cos(hourRad)
  const zenith = Math.acos(clamp(cosZenith, -1, 1))
  const elevationDeg = 90 - zenith * RAD

  const azimuthDeg =
    (Math.atan2(
      Math.sin(hourRad),
      Math.cos(hourRad) * Math.sin(latRad) - Math.tan(declination) * Math.cos(latRad),
    ) *
      RAD +
      180 +
      360) %
    360

  return {
    latitude: lat,
    date,
    timeMinutes: minutes,
    dayOfYear,
    elevationDeg,
    azimuthDeg,
    declinationDeg: declination * RAD,
    hourAngleDeg: hourAngle,
  }
}

/**
 * Unit-ish direction from the room toward the sun, in scene space:
 * +X east, +Y up, -Z north. Scale with `distance` to position the light.
 */
export const sunVector = (position, distance = 1) => {
  const elevation = (position?.elevationDeg ?? 0) * DEG
  const azimuth = (position?.azimuthDeg ?? 0) * DEG
  const horizontal = Math.cos(elevation) * distance

  return [
    Math.sin(azimuth) * horizontal,
    Math.sin(elevation) * distance,
    -Math.cos(azimuth) * horizontal,
  ]
}

/** Direct-light intensity: zero at night, ramping up with sun altitude. */
export const sunIntensity = (elevationDeg) => {
  if (!isFiniteNumber(elevationDeg) || elevationDeg <= 0) {
    return 0
  }

  return 0.12 + 1.45 * Math.sin(elevationDeg * DEG)
}

/** 0 at high sun, 1 at the horizon — used to warm the light near sunset. */
export const sunWarmth = (elevationDeg) => {
  if (!isFiniteNumber(elevationDeg)) {
    return 0
  }

  return 1 - clamp(elevationDeg / 30, 0, 1)
}

/** Hex colour for the direct sun light: warm near the horizon, neutral white high. */
export const sunColor = (elevationDeg) => {
  const warmth = sunWarmth(elevationDeg)
  const low = [255, 176, 102]
  const high = [255, 248, 240]
  const mix = low.map((channel, index) => Math.round(channel + (high[index] - channel) * (1 - warmth)))
  return `#${mix.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

export const describeSun = (position) => {
  if (!position || position.elevationDeg <= 0) {
    return 'Sun below the horizon — no direct light.'
  }

  return `Sun altitude ${Math.round(position.elevationDeg)}°, azimuth ${Math.round(
    position.azimuthDeg,
  )}° from north.`
}
