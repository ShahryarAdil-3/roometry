import { expect, test } from '@playwright/test'
import { createThreeRoomPlan } from './helpers/threeRoomPlan'

test('imports a sample .glb, places it in the room and keeps it after reload', async ({ page }) => {
  test.setTimeout(150_000)
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.addInitScript(() => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
  })
  await page.goto('/dashboard')

  const image = await createThreeRoomPlan(page)
  await page.getByRole('button', { name: 'Import Floor Plan', exact: true }).click()
  await page.locator('.fimp-dropzone input[type="file"]').setInputFiles({
    name: 'three-room-plan.png',
    mimeType: 'image/png',
    buffer: image,
  })
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByText('3 rooms detected', { exact: false })).toBeVisible()
  await page.getByPlaceholder('e.g. My Apartment').fill('Model Apartment')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('button', { name: 'Create Project', exact: true }).click()

  await expect(page).toHaveURL(/\/app\//)
  await page.getByRole('button', { name: '3D Visualize', exact: true }).click()
  const stage3D = page.locator('.editor-canvas-stage')
  await expect(stage3D).toHaveAttribute('data-renderer-ready', 'true', { timeout: 30_000 })

  await page.locator('summary').filter({ hasText: 'Furniture' }).click()
  await page.getByRole('button', { name: 'Load sample', exact: true }).click()
  await expect(page.getByText('Sample model ready', { exact: false })).toBeVisible({
    timeout: 60_000,
  })

  const sampleRow = page.locator('.imported-model-list li', { hasText: 'Sample chair' })
  await expect(sampleRow).toBeVisible()
  await sampleRow.getByRole('button', { name: 'Place', exact: true }).click()
  await expect(page.getByText('Placement active: click in 3D to drop imported', { exact: false })).toBeVisible()

  await page.getByRole('combobox', { name: 'Camera' }).selectOption('top')
  const canvas = page.locator('.editor-canvas-stage canvas')
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(150)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)

  const placed = await page.evaluate(() => {
    const raw = JSON.parse(window.localStorage.getItem('roometry-scene') ?? '{}')
    return raw.state?.furniture?.at(-1) ?? null
  })
  expect(placed).not.toBeNull()
  expect(placed.modelId).toBe('sample-chair')
  expect(placed.type).toBe('imported')
  expect(placed.label).toBe('Sample chair (demo)')

  const library = await page.evaluate(() => {
    const raw = JSON.parse(window.localStorage.getItem('roometry-scene') ?? '{}')
    return raw.state?.importedModels ?? null
  })
  expect(library).toHaveLength(1)
  expect(library[0].url).toBe('/models/sample-chair.glb')

  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.editor-save-status')).toHaveText(/^Saved/)
  await page.reload()
  await page.getByRole('button', { name: '3D Visualize', exact: true }).click()
  await expect(page.locator('.editor-canvas-stage')).toHaveAttribute(
    'data-renderer-ready',
    'true',
    { timeout: 30_000 },
  )
  await page.waitForTimeout(1500)
  const afterReload = await page.evaluate(() => {
    const raw = JSON.parse(window.localStorage.getItem('roometry-scene') ?? '{}')
    return {
      furniture: raw.state?.furniture?.at(-1) ?? null,
      models: raw.state?.importedModels ?? null,
    }
  })
  expect(afterReload.furniture?.modelId).toBe('sample-chair')
  expect(afterReload.models?.[0]?.url).toBe('/models/sample-chair.glb')
  expect(pageErrors).toEqual([])
})

test('validates .glb uploads and rejects broken files', async ({ page }) => {
  await page.goto('/')

  const result = await page.evaluate(async () => {
    const modelsPath = '/src/utils/glbModels.js'
    const models = await import(modelsPath)

    const wrongType = models.validateModelFile(
      new File([new Uint8Array(10)], 'chair.obj'),
    )
    const tooLarge = models.validateModelFile(
      new File([new Uint8Array(models.MAX_MODEL_BYTES + 1)], 'sofa.glb'),
    )
    const ok = models.validateModelFile(new File([new Uint8Array(10)], 'chair.glb'))

    let brokenMessage = ''
    try {
      await models.inspectGlb(new Uint8Array([1, 2, 3, 4]).buffer)
    } catch (error) {
      brokenMessage = error instanceof Error ? error.message : String(error)
    }

    const response = await fetch('/models/sample-chair.glb')
    const sample = await models.inspectGlb(await response.arrayBuffer())

    return {
      wrongType,
      tooLarge,
      ok,
      brokenMessage,
      sampleMeshCount: sample.meshCount,
      sampleMaxDimension: sample.maxDimension,
    }
  })

  expect(result.wrongType).toContain('Only binary glTF')
  expect(result.tooLarge).toContain('under 1 MB')
  expect(result.ok).toBe('')
  expect(result.brokenMessage).toContain('not a valid .glb')
  expect(result.sampleMeshCount).toBeGreaterThan(0)
  expect(result.sampleMaxDimension).toBeGreaterThan(0)
})
