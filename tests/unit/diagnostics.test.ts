import {afterEach, describe, expect, it} from "bun:test"
import {STUDIO_ERRORS, StudioError} from "../../source/errors.ts"
import {assertCompatibility, checkCompatibility} from "../../source/services/compatibility.ts"
import {runDiagnostics} from "../../source/services/diagnostics.ts"
import {cleanup, createTestApp, tempDir} from "../helpers.ts"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) cleanup(dir)
})

function baseHealth() {
  return {
    status: "healthy" as const,
    enabled: true,
    version: "0.1.0",
    contractVersion: "1.0.0",
    basePath: "/studio",
    auth: {mode: "bearer" as const},
    capabilities: ["crud"] as any,
    assets: {directory: "dist/ui", available: true},
    checks: [{name: "config", status: "pass" as const, message: "ok"}],
  }
}

describe("diagnostics and compatibility", () => {
  it("reports pending migrations without applying them in production", () => {
    const report = runDiagnostics({
      health: baseHealth(),
      environment: "production",
      adapter: {name: "memory", version: "1.0.0"},
      migrations: [{id: "002", name: "add-orders", pending: true}],
    })
    expect(report.pendingMigrations).toEqual([{id: "002", name: "add-orders"}])
    expect(report.status).toBe("degraded")
    expect(report.checks.find((check) => check.name === "migrations")?.status).toBe("warn")
  })

  it("names missing adapter operations and provider secrets with remediation", () => {
    const report = runDiagnostics({
      health: baseHealth(),
      adapter: {name: "memory", operations: ["list"], required: ["list", "write"]},
      providers: [{name: "vault", available: false, required: true, env: "VAULT_SECRET"}],
      quotas: [{dimension: "rows", used: 100, limit: 100}],
    })
    expect(report.status).toBe("unhealthy")
    const adapterCheck = report.checks.find((check) => check.name === "adapter")!
    expect(adapterCheck.message).toContain("write")
    expect(adapterCheck.remediation).toContain("missing adapter operations")
    const providerCheck = report.checks.find((check) => check.name === "provider:vault")!
    expect(providerCheck.remediation).toContain("VAULT_SECRET")
    expect(report.checks.find((check) => check.name === "quota:rows")?.status).toBe("warn")
  })

  it("reports a fail-closed compatibility refusal with the migration guide", () => {
    const report = checkCompatibility("1.0.0", "2.0.0")
    expect(report.compatible).toBe(false)
    expect(report.migrationGuide).toContain("migration.md")
    expect(report.message).toContain("migration.md")
    try {
      assertCompatibility("1.0.0", "2.0.0")
      throw new Error("expected refusal")
    } catch (error) {
      expect(error).toBeInstanceOf(StudioError)
      expect((error as StudioError).code).toBe(STUDIO_ERRORS.CONTRACT_INCOMPATIBLE.code)
    }
  })

  it("fails the kernel health check on an incompatible contract version", async () => {
    const app = createTestApp({}, {contractVersion: "2.0.0"})
    const health = await app.kernel.health()
    expect(health.status).toBe("unhealthy")
    expect(health.checks.find((check) => check.name === "compatibility")?.status).toBe("fail")
  })

  it("reports adapter version and pending migrations through doctor", async () => {
    const dir = tempDir()
    dirs.push(dir)
    const app = createTestApp({}, {workdir: dir, migrations: [{id: "003", name: "x", pending: true}]})
    const health = await app.kernel.health()
    expect(health.checks.find((check) => check.name === "migrations")?.status).toBe("warn")
    expect(app.kernel.services.audit).toBeDefined()
  })
})
