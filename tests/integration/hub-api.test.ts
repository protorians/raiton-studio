import {afterEach, describe, expect, it} from "bun:test"
import fs from "node:fs"
import path from "node:path"
import {cleanup, createTestApp, tempDir} from "../helpers.ts"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) cleanup(dir)
})

describe("hub API routes", () => {
  it("publishes a public health endpoint and an authenticated instance summary", async () => {
    const dir = tempDir()
    dirs.push(dir)
    const app = createTestApp({}, {workdir: dir, environment: "staging"})
    const health = await app.api("/hub/health", {token: null})
    expect(health.status).toBe(200)
    expect((await health.json()).version).toBeDefined()
    const unauthenticated = await app.api("/hub/summary", {token: null})
    expect(unauthenticated.status).toBe(401)
    const summary = await app.api("/hub/summary")
    expect(summary.status).toBe(200)
    const payload = await summary.json()
    expect(payload.environment).toBe("staging")
    expect(payload.capabilities).toContain("hub")
    expect(JSON.stringify(payload)).not.toContain("token")
  })

  it("lists registered projects and isolates failures", async () => {
    const dir = tempDir()
    dirs.push(dir)
    fs.writeFileSync(
      path.join(dir, "studio.projects.json"),
      JSON.stringify({
        version: 1,
        projects: [
          {id: "alpha", name: "Alpha", url: "http://127.0.0.1:1/studio", environment: "development", tags: []},
        ],
      }),
    )
    const app = createTestApp({}, {workdir: dir})
    const response = await app.api("/hub/projects")
    expect(response.status).toBe(200)
    const payload = await response.json()
    expect(payload.projects).toHaveLength(1)
    expect(payload.projects[0].health).toBe("down")
    expect(payload.projects[0].errorCode).toBe("STUDIO_HUB_UNAVAILABLE")
  })

  it("mounts no hub route when the capability is disabled", async () => {
    const app = createTestApp({capabilities: {hub: false}})
    expect((await app.api("/hub/health", {token: null})).status).toBe(404)
    expect((await app.api("/hub/summary")).status).toBe(404)
  })
})
