// Splits a wall into solid rectangular panels around door and window openings.
//
// Coordinates are wall-local: `offset` runs along the wall from -length/2 to
// length/2, `bottom`/`top` run vertically from 0 to wallHeight. Openings may
// overlap; the result covers the wall minus the union of their rectangles.

export interface WallOpening {
  offset: number
  width: number
  bottom: number
  top: number
}

export interface WallPiece {
  x: number
  y: number
  width: number
  height: number
}

const EPSILON = 1e-4

export function buildWallPieces(
  wallLength: number,
  wallHeight: number,
  openings: WallOpening[],
): WallPiece[] {
  if (!(wallLength > 0) || !(wallHeight > 0)) {
    return []
  }

  const min = -wallLength / 2
  const max = wallLength / 2
  const intervals = openings
    .map((opening) => ({
      start: Math.max(min, opening.offset - opening.width / 2),
      end: Math.min(max, opening.offset + opening.width / 2),
      bottom: Math.max(0, opening.bottom),
      top: Math.min(wallHeight, opening.top),
    }))
    .filter((opening) => opening.end - opening.start > EPSILON && opening.top - opening.bottom > EPSILON)

  const boundaries = new Set<number>([min, max])
  for (const interval of intervals) {
    boundaries.add(interval.start)
    boundaries.add(interval.end)
  }
  const columns = [...boundaries].sort((a, b) => a - b)
  const pieces: WallPiece[] = []

  for (let index = 0; index < columns.length - 1; index += 1) {
    const start = columns[index]
    const end = columns[index + 1]
    const width = end - start
    if (width <= EPSILON) {
      continue
    }

    const middle = (start + end) / 2
    const blocked = intervals
      .filter((interval) => interval.start < middle && interval.end > middle)
      .map((interval) => ({ bottom: interval.bottom, top: interval.top }))
      .sort((a, b) => a.bottom - b.bottom)

    const merged: { bottom: number; top: number }[] = []
    for (const range of blocked) {
      const last = merged[merged.length - 1]
      if (last && range.bottom <= last.top + EPSILON) {
        last.top = Math.max(last.top, range.top)
      } else {
        merged.push({ ...range })
      }
    }

    let cursor = 0
    for (const range of merged) {
      if (range.bottom - cursor > EPSILON) {
        pieces.push({
          x: (start + end) / 2,
          y: (cursor + range.bottom) / 2,
          width,
          height: range.bottom - cursor,
        })
      }
      cursor = Math.max(cursor, range.top)
    }

    if (wallHeight - cursor > EPSILON) {
      pieces.push({
        x: (start + end) / 2,
        y: (cursor + wallHeight) / 2,
        width,
        height: wallHeight - cursor,
      })
    }
  }

  return pieces
}