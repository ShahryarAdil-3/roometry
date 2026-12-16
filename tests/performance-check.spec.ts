import { expect, test } from '@playwright/test'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { resolve } from 'node:path'

for (const [name, requestedPath, destination] of [
  ['pathname', '/', '/login'],
  ['query', '/?expected=landing', '/?expected=login'],
]) {
  test(`performance check rejects a same-origin ${name} redirect`, async () => {
    test.setTimeout(120000)
    const server = createServer((request, response) => {
      if (request.url === requestedPath) {
        response.writeHead(302, { Location: destination })
        response.end()
      } else {
        response.writeHead(200, { 'Content-Type': 'text/html' })
        response.end('<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Wrong page</title></head><body><h1>This is not the landing</h1></body></html>')
      }
    })
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Missing test server port')
    const child = spawn(process.execPath, [resolve('scripts/check-performance.mjs'), `http://127.0.0.1:${address.port}${requestedPath}`], {
      env: { ...process.env, PERF_RUNS: '1', PERF_LABEL: 'redirect-regression' },
      timeout: 90000,
    })
    let output = ''
    child.stdout.on('data', (data) => { output += data })
    child.stderr.on('data', (data) => { output += data })
    try {
      const code = await new Promise<number | null>((done, reject) => {
        child.on('error', reject)
        child.on('close', done)
      })
      expect(code, output).toBe(1)
      expect(output).toContain('Audit did not reach the requested page')
    } finally {
      child.kill()
      await new Promise<void>((done) => server.close(() => done()))
    }
  })
}
