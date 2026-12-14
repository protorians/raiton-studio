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
  fs.mkdirSync(path.join(dir, "assets"), {recursive: true})
  fs.writeFileSync(path.join(dir, "assets", "app.js"), "console.log('ok')")
  return dir
}

describe("Studio basePath and assets", () => {
  for (const basePath of ["/studio", "/admin", "/internal/studio"]) {
    it(`serves the SPA and API under ${basePath}`, async () => {
      const assetsDirectory = assetsFixture()
      const app = createTestApp({basePath}, {assetsDirectory})
      const page = await app.fetch(new Request(`http://localhost${basePath}/orders`))
      expect(page.status).toBe(200)
      const html = await page.text()
      expect(html).toContain(`<base href="${basePath}/">`)
      expect(page.headers.get("cache-control")).toBe("no-cache")
      const asset = await app.fetch(new Request(`http://localhost${basePath}/assets/app.js`))
      expect(asset.status).toBe(200)
      expect(asset.headers.get("cache-control")).toContain("immutable")
      const session = await app.api("/session")
      expect(session.status).toBe(200)
      const outside = await app.fetch(new Request("http://localhost/other"))
      expect(outside.status).toBe(404)
    })
  }

  it("blocks path traversal attempts", async () => {
    const assetsDirectory = assetsFixture()
    const app = createTestApp({}, {assetsDirectory})
    for (const attempt of [
      "../../package.json",
      "..%2f..%2fpackage.json",
      "%2e%2e/%2e%2e/package.json",
      "assets/..%00/app.js",
    ]) {
      const response = await app.fetch(new Request(`http://localhost/studio/${attempt}`))
      expect([400, 403, 404]).toContain(response.status)
      const text = await response.text()
      expect(text).not.toContain("@raiton/studio")
    }
  })

  it("does not leak assets outside a custom base path", async () => {
    const app = createTestApp({basePath: "/admin"}, {assetsDirectory: assetsFixture()})
    const response = await app.fetch(new Request("http://localhost/studio/assets/app.js"))
    expect(response.status).toBe(404)
  })
})
