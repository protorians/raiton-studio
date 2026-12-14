import fs from "node:fs"
import path from "node:path"
import zlib from "node:zlib"

const DIST = path.resolve(import.meta.dir, "..", "dist", "ui")
const INITIAL_BUDGET_BYTES = 250 * 1024
const MAX_FILE_BUDGET_BYTES = 1024 * 1024

function walk(directory: string): string[] {
  if (!fs.existsSync(directory)) return []
  const entries: string[] = []
  for (const entry of fs.readdirSync(directory, {withFileTypes: true})) {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) entries.push(...walk(full))
    else entries.push(full)
  }
  return entries
}

const files = walk(DIST)
if (!fs.existsSync(path.join(DIST, "index.html"))) {
  console.error("dist/ui/index.html is missing. Run `bun run build:ui` first.")
  process.exit(1)
}

let failures = 0
let totalGzip = 0
for (const file of files) {
  const relative = path.relative(DIST, file)
  const content = fs.readFileSync(file)
  const gzip = zlib.gzipSync(content).length
  const isInitial = /\.(html|css)$/.test(relative) || /^assets\/index-[^/]+\.js$/.test(relative)
  if (isInitial && gzip > INITIAL_BUDGET_BYTES) {
    console.error(`${relative}: ${gzip} bytes gzip exceeds the initial budget (${INITIAL_BUDGET_BYTES}).`)
    failures += 1
  }
  if (gzip > MAX_FILE_BUDGET_BYTES) {
    console.error(`${relative}: ${gzip} bytes gzip exceeds the chunk budget (${MAX_FILE_BUDGET_BYTES}).`)
    failures += 1
  }
  if (isInitial) totalGzip += gzip
}

console.log(`UI bundle: ${files.length} file(s), initial ${(totalGzip / 1024).toFixed(1)} KiB gzip.`)
if (failures > 0) process.exit(1)
