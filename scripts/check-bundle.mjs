import { gzipSync } from 'node:zlib'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

const distDir = resolve(process.argv[2] ?? 'dist/assets')
const KiB = 1024
const budgets = [
  { name: 'entry bundle', match: /^index-.*\.js$/, limit: 300 * KiB },
  { name: 'editor chunk', match: /^Editor-.*\.js$/, limit: 270 * KiB },
]

if (!existsSync(distDir)) {
  console.error(`Bundle check: ${distDir} does not exist. Run "npm run build" first.`)
  process.exit(1)
}

const files = readdirSync(distDir).filter((file) => file.endsWith('.js'))
let failed = false

try {
  const root = resolve(distDir, '..')
  const manifest = JSON.parse(readFileSync(join(root, '.vite/manifest.json'), 'utf8'))
  const visited = new Set()
  const initialFiles = new Set()
  const collect = (key) => {
    if (visited.has(key)) return
    const chunk = manifest[key]
    if (!chunk?.file) throw new Error(`Missing manifest import: ${key}`)
    visited.add(key)
    if (chunk.file.endsWith('.js')) initialFiles.add(chunk.file)
    for (const dependency of chunk.imports ?? []) collect(dependency)
  }
  collect('index.html')
  const bytes = [...initialFiles].reduce((sum, file) => sum + gzipSync(readFileSync(join(root, file))).length, 0)
  const limit = 150 * KiB
  const message = `Bundle check: initial JavaScript is ${(bytes / KiB).toFixed(1)} KiB gzip across ${initialFiles.size} files (limit 150 KiB).`
  if (bytes > limit) {
    console.error(message)
    failed = true
  } else console.log(message)
} catch (error) {
  console.error(`Bundle check: initial JavaScript graph could not be verified: ${error.message}`)
  failed = true
}

for (const budget of budgets) {
  const matches = files.filter((file) => budget.match.test(file))
  if (matches.length === 0) {
    console.error(`Bundle check: no ${budget.name} found in ${distDir}.`)
    failed = true
    continue
  }
  for (const file of matches) {
    const gzipBytes = gzipSync(readFileSync(join(distDir, file))).length
    const size = (gzipBytes / KiB).toFixed(1)
    const limit = (budget.limit / KiB).toFixed(0)
    if (gzipBytes > budget.limit) {
      console.error(`Bundle check: ${budget.name} ${file} is ${size} kB gzip (limit ${limit} kB).`)
      failed = true
    } else {
      console.log(`Bundle check: ${budget.name} ${file} is ${size} kB gzip (limit ${limit} kB).`)
    }
  }
}

process.exit(failed ? 1 : 0)
