// Three.js stays outside the entry bundle, shared by the lazy demo and editor scenes.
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
