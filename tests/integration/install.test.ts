import {afterEach, describe, expect, it} from "bun:test"
import fs from "node:fs"
import path from "node:path"
import {StudioCliService} from "../../source/cli/service.ts"
import {loadStudioConfig} from "../../source/config.ts"
import {cleanup, createTestApp, tempDir} from "../helpers.ts"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) cleanup(dir)
})

describe("US1 install and activate", () => {
  it("initializes a versionable config and reports a healthy diagnostic", async () => {
    const dir = tempDir()
    dirs.push(dir)
    const cli = new StudioCliService(dir)
    const init = await cli.init({capabilities: ["crud", "inspectors"], basePath: "/admin"})
    expect(init.code).toBe(0)
    const data = init.data as any
    expect(data.capabilities).toEqual(["crud", "inspectors"])
    expect(data.migrations).toBeDefined()
    expect(fs.existsSync(path.join(dir, "raiton-studio.config.json"))).toBe(true)
    const loaded = loadStudioConfig(dir, {NODE_ENV: "test"})
    expect(loaded.basePath).toBe("/admin")
    expect(loaded.capabilities.crud).toBe(true)
    expect(loaded.capabilities.playground).toBe(false)

    const doctor = await cli.doctor()
    expect(doctor.code).toBe(0)
    expect((doctor.data as any).diagnostics.healthy).toBe(true)
    expect((doctor.data as any).capabilities).toEqual(["crud", "inspectors"])
  })

  it("reports adapter version and pending migrations in the diagnostic", async () => {
    const app = createTestApp(
      {},
      {
        adapter: {name: "memory", version: "1.2.3", operations: ["list", "get"], required: ["list", "get"]},
        migrations: [{id: "002", name: "add-views", pending: true}],
      },
    )
    const health = await app.kernel.health()
    expect(health.status).toBe("degraded")
    const response = await app.api("/health", {token: null})
    const payload = await response.json()
    expect(payload.checks.find((check: any) => check.name === "adapter").message).toContain("1.2.3")
    expect(payload.checks.find((check: any) => check.name === "migrations").status).toBe("warn")
  })

  it("fails when the adapter is incomplete", async () => {
    const app = createTestApp(
      {},
      {adapter: {name: "memory", version: "1.0.0", operations: ["list"], required: ["list", "query"]}},
    )
    const health = await app.kernel.health()
    expect(health.status).toBe("unhealthy")
    expect(health.checks.find((check) => check.name === "adapter")?.status).toBe("fail")
  })
})
