import {describe, expect, it} from "bun:test"
import {createTestApp} from "../helpers.ts"

describe("diagnostics API", () => {
  it("exposes the doctor report on GET /diagnostics", async () => {
    const app = createTestApp()
    const response = await app.api("/diagnostics")
    expect(response.status).toBe(200)
    const report = await response.json()
    expect(report.healthy).toBe(true)
    expect(report.status).toBe("healthy")
    expect(report.adapterVersion).toBe("0.4.0")
    expect(report.activeCapabilities).toContain("crud")
    expect(report.compatibility.compatible).toBe(true)
    expect(report.checks.map((check: any) => check.name)).toEqual(
      expect.arrayContaining(["config", "auth", "assets", "capabilities", "adapter", "compatibility"]),
    )
  })

  it("reports pending migrations without applying them", async () => {
    const app = createTestApp({}, {migrations: [{id: "004", name: "add-views", pending: true}]})
    const report = await (await app.api("/diagnostics")).json()
    expect(report.status).toBe("degraded")
    expect(report.pendingMigrations).toEqual([{id: "004", name: "add-views"}])
    expect(report.checks.find((check: any) => check.name === "migrations")?.status).toBe("warn")
  })

  it("refuses principals without a read or inspect scope", async () => {
    const app = createTestApp({}, {scopes: ["studio:query"]})
    const response = await app.api("/diagnostics")
    expect(response.status).toBe(403)
    expect((await response.json()).code).toBe("STUDIO_PERMISSION_DENIED")
  })
})
