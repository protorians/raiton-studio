import {afterEach, describe, expect, it} from "bun:test"
import path from "node:path"
import {cleanup, createTestApp, tempDir} from "../helpers.ts"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) cleanup(dir)
})

describe("missing UI build", () => {
  it("returns an actionable 503 page when dist/ui is absent", async () => {
    const dir = tempDir()
    dirs.push(dir)
    const app = createTestApp({}, {assetsDirectory: path.join(dir, "missing-ui")})
    const response = await app.fetch(new Request("http://localhost/studio/"))
    expect(response.status).toBe(503)
    const html = await response.text()
    expect(html).toContain("bun run build:ui")
    expect(html).toContain("/studio")
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'")
  })

  it("reports the missing assets in the health check", async () => {
    const dir = tempDir()
    dirs.push(dir)
    const app = createTestApp({}, {assetsDirectory: path.join(dir, "missing-ui")})
    const health = await app.api("/health", {token: null})
    expect(health.status).toBe(200)
    const payload = await health.json()
    expect(payload.assets.available).toBe(false)
    expect(payload.status).toBe("degraded")
  })
})
