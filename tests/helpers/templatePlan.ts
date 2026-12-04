import type { Page } from '@playwright/test'

/**
 * 1000x700 plan with a solid title banner, a 12px outer wall and a free-standing
 * 12px-walled room inside it. The inner room's wall ring is compact and hollow,
 * so a bounding-box-only furniture classifier mistakes it for a solid block and
 * deletes it. Opening its door gap would then merge it into the main room.
 */
export async function createTemplatePlanBase64(page: Page) {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1000
    canvas.height = 700
    const context = canvas.getContext('2d')!
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#151515'

    // Title banner: a solid, disconnected bar above the plan.
    context.fillStyle = '#5f6b73'
    context.fillRect(80, 15, 840, 45)
    context.fillStyle = '#151515'

    // Outer walls (12px) with a 70px entrance gap in the bottom wall.
    context.fillRect(80, 90, 840, 12)
    context.fillRect(80, 90, 12, 590)
    context.fillRect(908, 90, 12, 590)
    context.fillRect(80, 668, 400, 12)
    context.fillRect(550, 668, 370, 12)

    // Free-standing inner room (12px walls) with a 60px door gap.
    context.fillRect(300, 200, 240, 12)
    context.fillRect(300, 200, 12, 180)
    context.fillRect(528, 200, 12, 180)
    context.fillRect(300, 368, 90, 12)
    context.fillRect(450, 368, 90, 12)

    return canvas.toDataURL('image/png').split(',')[1]
  })
}
