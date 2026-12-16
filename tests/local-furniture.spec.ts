import { expect, test } from '@playwright/test'

test.describe.configure({ timeout: 90_000 })

test('bundled furniture catalog is local, licensed, self-contained and includes all fixture kinds', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const glbModulePath = '/src/utils/glbModels.js'
    const { inspectGlb } = await import(/* @vite-ignore */ glbModulePath)
    const response = await fetch('/furniture/catalog.json')
    const catalog = await response.json()
    const assets = await fetch('/furniture/licenses.json').then((r) => r.json())
    const problems: string[] = []
    const metrics: Record<string, { size: number; meshes: number }> = {}
    for (const entry of catalog) {
      if (typeof entry.id !== 'string' || !entry.id) problems.push(`bad id ${JSON.stringify(entry.id)}`)
      if (typeof entry.name !== 'string' || !entry.name) problems.push(`${entry.id} missing name`)
      if (typeof entry.type !== 'string' || !entry.type) problems.push(`${entry.id} missing type`)
      if (typeof entry.category !== 'string' || !entry.category) problems.push(`${entry.id} missing category`)
      if (!/^\/furniture\/[a-z0-9-]+\.glb$/.test(entry.url ?? '')) problems.push(`${entry.id} non-local url`)
      if (!/^\/furniture\/thumbs\/[a-z0-9-]+\.jpg$/.test(entry.thumbnail ?? '')) problems.push(`${entry.id} non-local thumbnail`)
      if (!Array.isArray(entry.scale) || entry.scale.length !== 3 || entry.scale.some((v: number) => !Number.isFinite(v) || v <= 0)) problems.push(`${entry.id} bad scale`)
      if (typeof entry.author !== 'string' || !entry.author) problems.push(`${entry.id} missing author`)
      if (!['CC0-1.0', 'CC-BY-4.0'].includes(entry.license)) problems.push(`${entry.id} unexpected license`)
      if (!/^https:\/\//.test(entry.licenseUrl ?? '')) problems.push(`${entry.id} missing licenseUrl`)
      if (!/^https:\/\//.test(entry.source ?? '')) problems.push(`${entry.id} missing source`)
      if (!catalog.some((e: { id: string }) => e.id === entry.id) || !assets.assets.some((a: { id: string }) => a.id === entry.id)) {
        problems.push(`${entry.id} missing license record`)
      }
      const glb = await fetch(entry.url)
      if (!glb.ok) { problems.push(`${entry.id} model HTTP ${glb.status}`); continue }
      const buffer = await glb.arrayBuffer()
      if (buffer.byteLength > 8 * 1024 * 1024) problems.push(`${entry.id} exceeds 8 MiB GLB cap`)
      try {
        const info = await inspectGlb(buffer)
        metrics[entry.id] = { size: buffer.byteLength, meshes: info.meshCount }
        if (info.meshCount < 1 || info.maxDimension <= 0) problems.push(`${entry.id} empty model`)
      } catch (error) {
        problems.push(`${entry.id} invalid GLB: ${String(error)}`)
      }
      const thumb = await fetch(entry.thumbnail)
      if (!thumb.ok) problems.push(`${entry.id} thumbnail HTTP ${thumb.status}`)
      else {
        const bytes = await thumb.arrayBuffer()
        if (bytes.byteLength < 500) problems.push(`${entry.id} thumbnail too small`)
      }
    }
    const lightEntries = catalog.filter((entry: { light?: unknown }) => entry.light)
    const kinds = new Set(lightEntries.map((entry: { light: { kind: string } }) => entry.light.kind))
    const mounts = new Set(lightEntries.map((entry: { light: { mount: string } }) => entry.light.mount))
    for (const entry of lightEntries) {
      const light = entry.light
      if (!Array.isArray(light.bulb) || light.bulb.length !== 3 || light.bulb.some((v: number) => !Number.isFinite(v) || Math.abs(v) > 0.5)) problems.push(`${entry.id} bad bulb offset`)
      if (!(light.intensity > 0 && light.intensity <= 200)) problems.push(`${entry.id} bad default intensity`)
      if (!(light.temperature >= 2200 && light.temperature <= 6500)) problems.push(`${entry.id} bad default temperature`)
    }
    return {
      problems, count: catalog.length, metrics,
      kinds: [...kinds].sort(), mounts: [...mounts].sort(),
      ccBy: catalog.filter((entry: { license: string }) => entry.license === 'CC-BY-4.0').map((entry: { id: string; author: string }) => `${entry.id}:${entry.author}`),
    }
  })
  expect(result.problems).toEqual([])
  expect(result.count).toBeGreaterThanOrEqual(16)
  expect(result.kinds).toEqual(['floor', 'pendant', 'sconce', 'table'])
  expect(result.mounts).toEqual(['ceiling', 'floor', 'surface', 'wall'])
  expect(result.ccBy.length).toBeGreaterThan(0)
  expect(Object.keys(result.metrics).length).toBe(result.count)
})
