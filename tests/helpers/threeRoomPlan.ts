import type { Page } from '@playwright/test'

const bufferModulePath = 'node:buffer'
const { Buffer } = await import(bufferModulePath)

export async function createThreeRoomPlan(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 420
    const context = canvas.getContext('2d')!
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#151515'

    context.fillRect(80, 60, 480, 10)
    context.fillRect(80, 350, 480, 10)
    context.fillRect(80, 60, 10, 300)
    context.fillRect(550, 60, 10, 300)

    context.fillRect(300, 60, 10, 120)
    context.fillRect(300, 240, 10, 120)
    context.fillRect(300, 210, 100, 10)
    context.fillRect(450, 210, 110, 10)

    context.font = '18px sans-serif'
    context.fillText('BEDROOM', 125, 145)
    context.fillText('BATH', 375, 125)
    context.fillText('KITCHEN', 350, 295)
    return canvas.toDataURL('image/png').split(',')[1]
  })

  return Buffer.from(base64, 'base64')
}