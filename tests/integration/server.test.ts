import {afterEach, describe, expect, it} from "bun:test"
import fs from "node:fs"
import path from "node:path"
import {startStudioServer} from "../../source/http/server.ts"
import {cleanup, createTestApp, sampleResource, tempDir} from "../helpers.ts"

const dirs: string[] = []
const stops: Array<() => void> = []
afterEach(() => {
  for (const stop of stops.splice(0)) stop()
  for (const dir of dirs.splice(0)) cleanup(dir)
})

describe("standalone Studio server", () => {
  it("serves the API and SPA over HTTP under the base path", async () => {
    const assetsDirectory = tempDir()
    dirs.push(assetsDirectory)
    fs.writeFileSync(
      path.join(assetsDirectory, "index.html"),
      "<!doctype html><html><head></head><body>ok</body></html>",
    )
    const app = createTestApp({}, {resources: [sampleResource() as any], assetsDirectory})
    const server = startStudioServer(app.kernel, {port: 0, host: "127.0.0.1"})
    stops.push(server.stop)
    expect(server.port).toBeGreaterThan(0)

    const page = await fetch(`${server.url}/orders`)
    expect(page.status).toBe(200)
    expect(await page.text()).toContain('<base href="/studio/">')

    const health = await fetch(`http://${server.host}:${server.port}/studio/api/health`)
    expect(health.status).toBe(200)
    expect((await health.json()).status).toBe("healthy")

    const unauthorized = await fetch(`http://${server.host}:${server.port}/studio/api/session`)
    expect(unauthorized.status).toBe(401)

    const session = await fetch(`http://${server.host}:${server.port}/studio/api/session`, {
      headers: {Authorization: `Bearer ${app.token}`},
    })
    expect(session.status).toBe(200)
    expect((await session.json()).basePath).toBe("/studio")
  })
})
