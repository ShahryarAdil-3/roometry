import type { Page } from '@playwright/test'

/**
 * 800x600 plan with two internal walls (each with a door gap) and furniture:
 *  - outer walls 12px thick
 *  - vertical wall at x=420 with a 70px door gap
 *  - horizontal wall at y=300 in the right half with a 60px door gap
 *  - a solid 30x50 "bed" block and a text label inside the left room
 *
 * Expected detection: three rooms, and the solid block classified as furniture
 * (not as a wall or a room).
 */
export async function createFurnishedPlanBase64(page: Page) {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 800
    canvas.height = 600
    const context = canvas.getContext('2d')!
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#151515'

    // Outer wall rectangle (12px strokes).
    context.fillRect(60, 50, 680, 12)
    context.fillRect(60, 538, 680, 12)
    context.fillRect(60, 50, 12, 500)
    context.fillRect(728, 50, 12, 500)

    // Vertical divider with a 70px door gap.
    context.fillRect(420, 62, 12, 208)
    context.fillRect(420, 340, 12, 198)

    // Horizontal divider in the right half with a 60px door gap.
    context.fillRect(432, 300, 128, 12)
    context.fillRect(620, 300, 108, 12)

    // Furniture: a filled bed block and a text label (thin strokes).
    context.fillRect(150, 330, 30, 50)
    context.font = '20px sans-serif'
    context.fillText('BEDROOM', 150, 150)

    return canvas.toDataURL('image/png').split(',')[1]
  })
}
