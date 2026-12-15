import {afterEach, describe, expect, it} from "bun:test"
import fs from "node:fs"
import path from "node:path"
import {cleanup, createTestApp, tempDir} from "../helpers.ts"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) cleanup(dir)
})

function assetsFixture(): string {
  const dir = tempDir()
  dirs.push(dir)
  fs.writeFileSync(
    path.join(dir, "index.html"),
    "<!doctype html><html><head></head><body><div id='root'></div></body></html>",
  )
  return dir
}

describe("e2e shell", () => {
  it("serves the SPA deep link under a custom base path with health and diagnostics", async () => {
    const basePath = "/admin/studio"
    const app = createTestApp({basePath}, {assetsDirectory: assetsFixture()})

    const page = await app.fetch(new Request(`http://localhost${basePath}/diagnostics`))
    expect(page.status).toBe(200)
    const html = await page.text()
    expect(html).toContain(`<base href="${basePath}/">`)
    expect(page.headers.get("content-security-policy")).toContain("frame-ancestors 'none'")

    const health = await app.api("/health", {token: null})
    expect(health.status).toBe(200)
    expect((await health.json()).basePath).toBe(basePath)

    const session = await app.api("/session")
    expect((await session.json()).actorId).toBe("actor-test")

    const diagnostics = await app.api("/diagnostics")
    expect(diagnostics.status).toBe(200)
    expect((await diagnostics.json()).checks.length).toBeGreaterThan(0)
  })
})
