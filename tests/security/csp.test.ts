import {afterEach, describe, expect, it} from "bun:test"
import fs from "node:fs"
import path from "node:path"
import {cleanup, createTestApp, tempDir} from "../helpers.ts"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) cleanup(dir)
})

function assets(): string {
  const dir = tempDir()
  dirs.push(dir)
  fs.writeFileSync(path.join(dir, "index.html"), "<!doctype html><html><head></head><body></body></html>")
  return dir
}

describe("CSP and iframe protection", () => {
  it("sends strict same-origin headers on the SPA", async () => {
    const app = createTestApp({}, {assetsDirectory: assets()})
    const response = await app.fetch(new Request("http://localhost/studio/"))
    const csp = response.headers.get("content-security-policy") ?? ""
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("script-src 'self'")
    expect(csp).toContain("connect-src 'self'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toContain("unsafe-eval")
    expect(csp).not.toContain("*")
    expect(response.headers.get("x-frame-options")).toBe("DENY")
    expect(response.headers.get("x-content-type-options")).toBe("nosniff")
    expect(response.headers.get("access-control-allow-origin")).toBeNull()
  })

  it("sends the same security headers on API responses and errors", async () => {
    const app = createTestApp({}, {assetsDirectory: assets()})
    for (const response of [
      await app.api("/session"),
      await app.api("/session", {token: null}),
      await app.api("/missing"),
    ]) {
      expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'")
      expect(response.headers.get("x-frame-options")).toBe("DENY")
      expect(response.headers.get("access-control-allow-origin")).toBeNull()
    }
  })

  it("serves the shell with base href injection and no inline script", async () => {
    const app = createTestApp({basePath: "/admin/studio"}, {assetsDirectory: assets()})
    const response = await app.fetch(new Request("http://localhost/admin/studio/"))
    const html = await response.text()
    expect(html).toContain('<base href="/admin/studio/">')
    expect(html).not.toContain("<script>")
  })
})
