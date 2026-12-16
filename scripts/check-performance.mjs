import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { cpus, totalmem } from 'node:os'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('../', import.meta.url))
const url = process.argv[2] ?? 'http://127.0.0.1:4173/'
const runs = Number(process.env.PERF_RUNS ?? 3)
const minimum = Number(process.env.PERF_MIN_SCORE ?? 80)
const label = process.env.PERF_LABEL ?? 'check'
if (!Number.isInteger(runs) || runs < 1 || !Number.isFinite(minimum) || minimum < 0 || minimum > 100 || !/^[\w-]+$/.test(label)) {
  throw new Error('Use a positive PERF_RUNS, PERF_MIN_SCORE between 0 and 100, and an alphanumeric PERF_LABEL.')
}
const output = resolve(root, 'screenshots/performance', `${label}-${new Date().toISOString().replace(/[:.]/g, '-')}`)
mkdirSync(output, { recursive: true })
const chrome = process.env.CHROME_PATH ?? chromium.executablePath()
const lighthouse = resolve(root, 'node_modules/lighthouse/cli/index.js')
const environment = { cpu: cpus()[0].model, logicalCpus: cpus().length, memoryGiB: +(totalmem() / 2 ** 30).toFixed(1), node: process.version, chrome }
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
let preview
let failed = false
const measurements = []

try {
  if (!process.argv[2]) {
    preview = spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], { cwd: root, stdio: 'pipe' })
    let previewError = ''
    let launchError
    preview.stderr.on('data', (data) => { previewError += data })
    preview.on('error', (error) => { launchError = error.message })
    const deadline = Date.now() + 15000
    let ready = false
    while (Date.now() < deadline) {
      if (preview.exitCode !== null || launchError) throw new Error(`Preview failed: ${launchError ?? previewError}`)
      try { ready = (await fetch(url)).ok } catch { /* The preview may still be starting. */ }
      if (ready) break
      await new Promise((done) => setTimeout(done, 100))
    }
    if (!ready) throw new Error('Production preview did not start. Run npm run build first.')
  }

  for (const mode of ['mobile', 'desktop']) {
    const samples = []
    for (let index = 1; index <= runs; index++) {
      const reportPath = resolve(output, `${mode}-${index}.json`)
      console.log(`Lighthouse ${mode} ${index}/${runs}: ${url}`)
      const result = spawnSync(process.execPath, [lighthouse, url, '--only-categories=performance', '--output=json', `--output-path=${reportPath}`, '--chrome-flags=--headless --enable-unsafe-swiftshader --force-color-profile=srgb', '--no-enable-error-reporting', '--quiet', ...(mode === 'desktop' ? ['--preset=desktop'] : [])], {
        cwd: root, env: { ...process.env, CHROME_PATH: chrome }, encoding: 'utf8', timeout: 180000,
      })
      if (result.status !== 0) throw new Error(result.error?.message ?? result.stderr ?? 'Lighthouse failed')
      const report = JSON.parse(readFileSync(reportPath, 'utf8'))
      const requested = new URL(url)
      const reached = new URL(report.finalDisplayedUrl)
      if (report.runtimeError || reached.origin !== requested.origin || reached.pathname !== requested.pathname || reached.search !== requested.search) {
        throw new Error(`Audit did not reach the requested page: ${report.runtimeError?.message ?? report.finalDisplayedUrl}`)
      }
      const audits = report.audits
      const scripts = audits['resource-summary'].details.items.find((item) => item.resourceType === 'script')
      const opportunities = Object.values(audits).filter((audit) => audit.details?.overallSavingsMs > 0 || audit.metricSavings?.LCP > 0 || audit.metricSavings?.TBT > 0).map((audit) => ({
        id: audit.id, title: audit.title, displayValue: audit.displayValue,
        savingsMs: audit.details?.overallSavingsMs ?? audit.metricSavings?.LCP ?? audit.metricSavings?.TBT,
      })).sort((a, b) => b.savingsMs - a.savingsMs).slice(0, 8)
      const sample = {
        mode, run: index, timestamp: report.fetchTime, lighthouseVersion: report.lighthouseVersion,
        score: Math.round(report.categories.performance.score * 100),
        lcpMs: audits['largest-contentful-paint'].numericValue,
        tbtMs: audits['total-blocking-time'].numericValue,
        cls: audits['cumulative-layout-shift'].numericValue,
        speedIndexMs: audits['speed-index'].numericValue,
        jsTransferBytes: scripts?.transferSize ?? 0,
        jsResourceBytes: audits['network-requests'].details.items.filter((item) => item.resourceType === 'Script').reduce((sum, item) => sum + (item.resourceSize ?? 0), 0),
        totalTransferBytes: audits['total-byte-weight'].numericValue,
        opportunities, settings: report.configSettings, environment: report.environment,
      }
      samples.push(sample)
      console.log(JSON.stringify({ mode, score: sample.score, lcpMs: Math.round(sample.lcpMs), tbtMs: Math.round(sample.tbtMs), cls: sample.cls, speedIndexMs: Math.round(sample.speedIndexMs), jsKiB: +(sample.jsTransferBytes / 1024).toFixed(1) }))
    }
    const metrics = Object.fromEntries(['score', 'lcpMs', 'tbtMs', 'cls', 'speedIndexMs', 'jsTransferBytes', 'jsResourceBytes', 'totalTransferBytes'].map((key) => [key, median(samples.map((sample) => sample[key]))]))
    measurements.push({ mode, median: metrics, samples })
    if (metrics.score < minimum) failed = true
  }
  writeFileSync(resolve(output, 'summary.json'), JSON.stringify({ url, environment, minimum, measurements }, null, 2))
  console.log(`Reports: ${output}`)
  for (const measurement of measurements) console.log(`${measurement.mode} median: ${measurement.median.score}/100 (minimum ${minimum})`)
} finally {
  preview?.kill()
}
process.exitCode = failed ? 1 : 0
