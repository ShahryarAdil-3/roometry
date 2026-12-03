import { expect, test, type Page } from '@playwright/test'
import { Buffer } from 'node:buffer'
import { createFurnishedPlanBase64 } from './helpers/furnishedPlan'

type WorkerRecord = { terminated: number; replies: number; detached: boolean }
type DetectedRoom = { vertices: [number, number][] | null }
type FloorPlanAnalysis = {
  roomsPx: DetectedRoom[]
  furniturePx: unknown[]
  warnings: string[]
  scale: number
  threshold: number
  filterRadius: number
}
type ObservedWorker = Worker & { record: WorkerRecord }
type WorkerTestState = {
  workers: ObservedWorker[]
  held: (() => void)[]
  hold: boolean
  crash: boolean
  controller: AbortController
  pending: Promise<string>
  image: HTMLImageElement
}

declare global {
  interface Window {
    workerTest: WorkerTestState
    modalTest: { render: (isOpen: boolean) => void; unmount: () => void }
  }
}

async function openWorkerHarness(page: Page) {
  await page.route('**/__floor-plan-worker-test', (route) => route.fulfill({
    contentType: 'text/html',
    body: `<html><body><div id="root"></div><script type="module">
      import RefreshRuntime from '/@react-refresh';
      RefreshRuntime.injectIntoGlobalHook(window);
      window.$RefreshReg$ = () => {};
      window.$RefreshSig$ = () => type => type;
      window.__vite_plugin_react_preamble_installed__ = true;
    </script></body></html>`,
  }))
  await page.goto('/__floor-plan-worker-test')
  await page.evaluate(() => {
    const state: WorkerTestState = {
      workers: [], held: [], hold: false, crash: false,
      controller: new AbortController(), pending: Promise.resolve(''), image: new Image(),
    }
    window.workerTest = state
    const NativeWorker = window.Worker
    window.Worker = class extends NativeWorker {
      record: WorkerRecord
      listener: Worker['onmessage'] = null
      constructor(url: string | URL, options?: WorkerOptions) {
        const crashUrl = state.crash
          ? URL.createObjectURL(new Blob(['throw new Error("Worker startup failed")'], { type: 'text/javascript' }))
          : null
        super(crashUrl ?? url, options)
        if (crashUrl) URL.revokeObjectURL(crashUrl)
        this.record = { terminated: 0, replies: 0, detached: false }
        state.workers.push(this)
        this.addEventListener('message', () => { this.record.replies += 1 })
      }
      set onmessage(listener: Worker['onmessage']) {
        this.listener = listener
        super.onmessage = listener ? (event) => {
          if (state.hold) state.held.push(() => listener.call(this, event))
          else listener.call(this, event)
        } : null
      }
      get onmessage() { return this.listener }
      postMessage(message: unknown, transfer: Transferable[] | StructuredSerializeOptions = []) {
        const transferList = Array.isArray(transfer) ? transfer : transfer.transfer ?? []
        const buffer = transferList.find((item) => item instanceof ArrayBuffer) as ArrayBuffer | undefined
        super.postMessage(message, transferList)
        this.record.detached = buffer?.byteLength === 0
      }
      terminate() {
        this.record.terminated += 1
        super.terminate()
      }
    }
  })
}

async function mountModal(page: Page) {
  await page.evaluate(async () => {
    const reactPath = '/node_modules/.vite/deps/react.js'
    const domPath = '/node_modules/.vite/deps/react-dom_client.js'
    const modalPath = '/src/components/FloorPlanImportModal.jsx'
    const { default: React } = await import(reactPath)
    const { default: ReactDOM } = await import(domPath)
    const { default: Modal } = await import(modalPath)
    const root = ReactDOM.createRoot(document.getElementById('root'))
    const render = (isOpen: boolean) => root.render(React.createElement(Modal, {
      isOpen, onClose: () => render(false), onImport: () => {},
    }))
    ;window.modalTest = { render, unmount: () => root.unmount() }
    render(true)
  })
}

async function uploadPlan(page: Page, blank = false) {
  const base64 = blank
    ? await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 100
      return canvas.toDataURL('image/png').split(',')[1]
    })
    : await createFurnishedPlanBase64(page)
  await page.locator('.fimp-dropzone input[type="file"]').setInputFiles({
    name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64'),
  })
  await page.getByRole('button', { name: 'Next', exact: true }).click()
}

async function workerRecords(page: Page) {
  return page.evaluate(() => window.workerTest.workers.map((worker) => ({
    ...worker.record,
    handlersCleared: worker.onmessage === null && worker.onerror === null && worker.onmessageerror === null,
  })))
}

test('real worker delegates transferred pixels and matches synchronous golden fixtures at both scales', async ({ page }) => {
  await openWorkerHarness(page)
  const base64 = await createFurnishedPlanBase64(page)
  const result = await page.evaluate(async (encoded) => {
    const path = '/src/utils/floorPlanAnalyser.js'
    const analyser = await import(path)
    if (typeof analyser.analyseFloorPlanAsync !== 'function') return { available: false }
    const source = new Image()
    source.src = `data:image/png;base64,${encoded}`
    await source.decode()
    const fixtures: { sync: unknown; asyncResult: FloorPlanAnalysis }[] = []
    for (const { multiplier, options } of [
      { multiplier: 1, options: { assumedPlanWidthM: 12 } },
      { multiplier: 3, options: { assumedPlanWidthM: 12 } },
      { multiplier: 3, options: { assumedPlanWidthM: 12, threshold: 175, detailFilter: 1 } },
    ]) {
      const canvas = document.createElement('canvas')
      canvas.width = source.naturalWidth * multiplier
      canvas.height = source.naturalHeight * multiplier
      canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height)
      const image = new Image()
      image.src = canvas.toDataURL()
      await image.decode()
      const sync = analyser.analyseFloorPlan(image, options)
      const asyncResult = await analyser.analyseFloorPlanAsync(image, options)
      fixtures.push({ sync, asyncResult })
    }
    return { available: true, fixtures }
  }, base64)
  expect(result.available).toBe(true)
  for (const fixture of result.fixtures ?? []) expect(fixture.asyncResult).toEqual(fixture.sync)
  for (const fixture of result.fixtures?.slice(0, 2) ?? []) {
    expect(fixture.asyncResult.roomsPx).toHaveLength(3)
    expect(fixture.asyncResult.furniturePx.length).toBeGreaterThanOrEqual(1)
    expect(fixture.asyncResult.warnings).toEqual([])
    for (const room of fixture.asyncResult.roomsPx) expect(room.vertices).toHaveLength(4)
  }
  expect(result.fixtures?.[1].asyncResult.scale).toBeCloseTo(1400 / 2400)
  expect(result.fixtures?.[2].asyncResult).toMatchObject({ threshold: 175, filterRadius: 1 })
  expect(await workerRecords(page)).toEqual([
    { terminated: 1, replies: 1, detached: true, handlersCleared: true },
    { terminated: 1, replies: 1, detached: true, handlersCleared: true },
    { terminated: 1, replies: 1, detached: true, handlersCleared: true },
  ])
})

test('abort rejects stale computation, ignores queued results and leaves the next worker usable', async ({ page }) => {
  await openWorkerHarness(page)
  const base64 = await createFurnishedPlanBase64(page)
  const available = await page.evaluate(async (encoded) => {
    const path = '/src/utils/floorPlanAnalyser.js'
    const analyser = await import(path)
    if (typeof analyser.analyseFloorPlanAsync !== 'function') return false
    const image = new Image()
    image.src = `data:image/png;base64,${encoded}`
    await image.decode()
    const state = window.workerTest
    state.hold = true
    state.controller = new AbortController()
    state.pending = analyser.analyseFloorPlanAsync(image, {}, { signal: state.controller.signal })
      .then(() => 'resolved', (error: Error) => error.name)
    state.image = image
    return true
  }, base64)
  expect(available).toBe(true)
  await expect.poll(() => page.evaluate(() => window.workerTest.held.length)).toBe(1)
  const result = await page.evaluate(async () => {
    const path = '/src/utils/floorPlanAnalyser.js'
    const analyser = await import(path)
    const state = window.workerTest
    state.controller.abort()
    const outcome = await state.pending
    state.held.splice(0).forEach((deliver: () => void) => deliver())
    state.hold = false
    const next = await analyser.analyseFloorPlanAsync(state.image)
    const alreadyAborted = await analyser.analyseFloorPlanAsync(state.image, {}, { signal: state.controller.signal })
      .then(() => 'resolved', (error: Error) => error.name)
    const controller = new AbortController()
    const active = analyser.analyseFloorPlanAsync(state.image, {}, { signal: controller.signal })
      .then(() => 'resolved', (error: Error) => error.name)
    controller.abort()
    return { outcome, alreadyAborted, active: await active, rooms: next.roomsPx.length }
  })
  expect(result).toEqual({ outcome: 'AbortError', alreadyAborted: 'AbortError', active: 'AbortError', rooms: 3 })
  expect(await workerRecords(page)).toEqual([
    { terminated: 1, replies: 1, detached: true, handlersCleared: true },
    { terminated: 1, replies: 1, detached: true, handlersCleared: true },
    { terminated: 1, replies: 0, detached: true, handlersCleared: true },
  ])
})

test('worker computation and startup errors reject explicitly and release resources', async ({ page }) => {
  await openWorkerHarness(page)
  const base64 = await createFurnishedPlanBase64(page)
  const result = await page.evaluate(async (encoded) => {
    const path = '/src/utils/floorPlanAnalyser.js'
    const analyser = await import(path)
    if (typeof analyser.analyseFloorPlanAsync !== 'function') return { available: false }
    const image = new Image()
    image.src = `data:image/png;base64,${encoded}`
    await image.decode()
    const computationError = await analyser.analyseFloorPlanAsync(image, { assumedPlanWidthM: 12n })
      .then(() => '', (error: Error) => error.message)
    ;window.workerTest.crash = true
    const startupError = await analyser.analyseFloorPlanAsync(image)
      .then(() => '', (error: Error) => error.message)
    return { available: true, computationError, startupError }
  }, base64)
  expect(result.available).toBe(true)
  expect(result.computationError).toMatch(/BigInt/)
  expect(result.startupError).toMatch(/worker/i)
  expect(await workerRecords(page)).toEqual([
    { terminated: 1, replies: 1, detached: true, handlersCleared: true },
    { terminated: 1, replies: 0, detached: true, handlersCleared: true },
  ])
})

test('modal paints loading while worker is pending and keeps corrections after cancellation and error', async ({ page }) => {
  await openWorkerHarness(page)
  await mountModal(page)
  await page.evaluate(() => { window.workerTest.hold = true })
  await uploadPlan(page)
  await expect(page.getByText('Analysing floor plan…', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
  await expect.poll(() => page.evaluate(() => window.workerTest.held.length)).toBe(1)
  await page.evaluate(() => {
    const state = window.workerTest
    state.hold = false
    state.held.splice(0).forEach((deliver: () => void) => deliver())
  })
  await expect(page.getByText('3 rooms detected', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('button', { name: 'Remove room 2', exact: true }).click()
  await page.getByLabel('Name for room 1').fill('Corrected room')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.evaluate(() => { window.workerTest.hold = true })
  await page.getByRole('button', { name: 'Re-detect', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.workerTest.held.length)).toBe(1)
  await expect(page.getByLabel('Overall plan width (m)')).toBeDisabled()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.evaluate(() => {
    const state = window.workerTest
    state.hold = false
    state.held.splice(0).forEach((deliver: () => void) => deliver())
  })
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByText('2 rooms detected', { exact: false })).toBeVisible()
  await page.evaluate(() => { window.workerTest.crash = true })
  await page.getByRole('button', { name: 'Re-detect', exact: true }).click()
  await expect(page.locator('.fimp-preview-error')).toContainText(/worker/i)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.locator('.fimp-room-item')).toHaveCount(2)
  await expect(page.getByLabel('Name for room 1')).toHaveValue('Corrected room')
  expect((await workerRecords(page)).every((record) => record.terminated === 1 && record.handlersCleared)).toBe(true)
})

for (const action of ['close', 'external close', 'unmount', 'new upload']) {
  test(`modal cancels pending worker on ${action}`, async ({ page }) => {
    await openWorkerHarness(page)
    await mountModal(page)
    await page.evaluate(() => { window.workerTest.hold = true })
    await uploadPlan(page)
    await expect.poll(() => page.evaluate(() => window.workerTest.held.length)).toBe(1)
    if (action === 'close') {
      await page.getByRole('button', { name: 'Close import floor plan' }).click()
    } else if (action === 'new upload') {
      await page.getByRole('button', { name: 'Back', exact: true }).click()
      await uploadPlan(page, true)
      await expect.poll(() => page.evaluate(() => window.workerTest.held.length)).toBe(2)
    } else {
      await page.evaluate((operation) => {
        const modal = window.modalTest
        if (operation === 'unmount') modal.unmount()
        else modal.render(false)
      }, action)
    }
    expect((await workerRecords(page))[0]).toMatchObject({ terminated: 1, handlersCleared: true })
    await page.evaluate(() => {
      const state = window.workerTest
      state.hold = false
      state.held.splice(0).reverse().forEach((deliver) => deliver())
    })
    if (action === 'new upload') {
      await expect(page.locator('.fimp-preview-error')).toContainText('No wall outlines were found')
      await expect(page.getByText('3 rooms detected', { exact: false })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
    } else {
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
  })
}
