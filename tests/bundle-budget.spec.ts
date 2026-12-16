import { expect, test } from '@playwright/test'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const checkBudget = (files: Record<string, string>, imports = ['shared'], dynamicImports: string[] = []) => {
  const root = mkdtempSync(join(tmpdir(), 'roometry-budget-'))
  const assets = join(root, 'assets')
  mkdirSync(assets)
  mkdirSync(join(root, '.vite'))
  const manifest = {
    'index.html': { file: 'assets/index-test.js', isEntry: true, imports, dynamicImports },
    shared: { file: 'assets/shared-test.js' },
    editor: { file: 'assets/Editor-test.js' },
  }
  try {
    for (const [file, content] of Object.entries(files)) writeFileSync(join(assets, file), content)
    writeFileSync(join(root, '.vite/manifest.json'), JSON.stringify(manifest))
    return spawnSync(process.execPath, [resolve('scripts/check-bundle.mjs'), assets], { encoding: 'utf8' })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

const scriptOfSize = (bytes: number) => `const fixture = "${randomBytes(bytes).toString('base64')}";`

test('bundle budget rejects oversized static dependencies even when the entry fits', () => {
  const result = checkBudget({
    'index-test.js': scriptOfSize(130000),
    'shared-test.js': scriptOfSize(70000),
    'Editor-test.js': 'export default null',
  })
  expect(result.status).toBe(1)
  expect(result.stderr).toContain('initial JavaScript')
})

test('bundle budget counts shared imports once and excludes lazy routes', () => {
  const result = checkBudget({
    'index-test.js': 'export default null',
    'shared-test.js': scriptOfSize(100000),
    'Editor-test.js': scriptOfSize(200000),
  }, ['shared', 'shared'], ['editor'])
  expect(result.status).toBe(0)
  expect(result.stdout).toContain('initial JavaScript')
})

test('bundle budget fails closed when the dependency manifest is missing an import', () => {
  const result = checkBudget({
    'index-test.js': 'export default null',
    'Editor-test.js': 'export default null',
  }, ['missing'])
  expect(result.status).toBe(1)
})
