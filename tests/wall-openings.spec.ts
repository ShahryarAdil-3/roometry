import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('splits wall panels around a door and a window', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const modulePath = '/src/utils/wallOpenings.ts'
    const { buildWallPieces } = await import(modulePath) as typeof import('../src/utils/wallOpenings')
    const pieces = buildWallPieces(6, 2.8, [
      { offset: -1.5, width: 1, bottom: 0, top: 2.1 },
      { offset: 1.2, width: 1.2, bottom: 0.9, top: 2.1 },
    ])

    return {
      pieces,
      area: pieces.reduce((total, piece) => total + piece.width * piece.height, 0),
    }
  })

  expect(result.pieces).toHaveLength(6)
  expect(result.area).toBeCloseTo(13.26, 5)
  expect(result.pieces.filter((piece) => Math.abs(piece.y - 2.45) < 1e-6)).toHaveLength(2)
  expect(result.pieces.filter((piece) => Math.abs(piece.y - 0.45) < 1e-6)).toHaveLength(1)
})

test('unions overlapping openings and ignores ones outside the wall', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const modulePath = '/src/utils/wallOpenings.ts'
    const { buildWallPieces } = await import(modulePath) as typeof import('../src/utils/wallOpenings')
    const pieces = buildWallPieces(4, 2.8, [
      { offset: 0, width: 1.2, bottom: 0, top: 2.1 },
      { offset: 0.2, width: 1.4, bottom: 0.8, top: 2.6 },
    ])
    const outside = buildWallPieces(4, 2.8, [
      { offset: 5, width: 2, bottom: 0, top: 2.1 },
    ])

    return {
      area: pieces.reduce((total, piece) => total + piece.width * piece.height, 0),
      outside,
    }
  })

  expect(result.area).toBeCloseTo(7.59, 5)
  expect(result.outside).toEqual([{ x: 0, y: 1.4, width: 4, height: 2.8 }])
})