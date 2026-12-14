import type {StudioCheck, StudioHealthReport} from "../types.ts"
import {checkCompatibility, MIGRATION_GUIDE_URL} from "./compatibility.ts"

export interface DiagnosticInput {
  health: StudioHealthReport
  migrations?: Array<{id: string; name: string; pending: boolean; sql?: string}>
  adapter?: {name: string; version?: string; operations?: string[]; required?: string[]}
  providers?: Array<{name: string; available: boolean; env?: string; required?: boolean}>
  quotas?: Array<{dimension: string; used: number; limit: number}>
  environment?: string
  addons?: Record<string, boolean>
  contractVersion?: string
  expectedContractVersion?: string
}

export interface DiagnosticReport {
  status: StudioHealthReport["status"]
  healthy: boolean
  checks: StudioCheck[]
  activeCapabilities: string[]
  adapterVersion: string | null
  pendingMigrations: Array<{id: string; name: string}>
  compatibility: ReturnType<typeof checkCompatibility>
  generatedAt: string
}

export function runDiagnostics(input: DiagnosticInput, now: () => number = () => Date.now()): DiagnosticReport {
  const checks: StudioCheck[] = [...input.health.checks]
  const pendingMigrations = (input.migrations ?? []).filter((migration) => migration.pending)

  if (input.migrations && input.migrations.length > 0) {
    checks.push({
      name: "migrations",
      status: pendingMigrations.length > 0 ? "warn" : "pass",
      message:
        pendingMigrations.length > 0
          ? `${pendingMigrations.length} migration(s) pending: ${pendingMigrations.map((m) => m.id).join(", ")}`
          : "All migrations are applied.",
      remediation:
        pendingMigrations.length > 0
          ? `Run the migration plan outside production or review ${pendingMigrations.map((m) => m.id).join(", ")}.`
          : undefined,
    })
  }

  if (input.adapter) {
    const missing = (input.adapter.required ?? []).filter(
      (operation) => !(input.adapter!.operations ?? []).includes(operation),
    )
    checks.push({
      name: "adapter",
      status: missing.length > 0 ? "fail" : "pass",
      message:
        missing.length > 0
          ? `Adapter ${input.adapter.name} is missing operations: ${missing.join(", ")}`
          : `Adapter ${input.adapter.name}${input.adapter.version ? ` v${input.adapter.version}` : ""} is complete.`,
      remediation: missing.length > 0 ? "Implement the missing adapter operations before serving traffic." : undefined,
    })
  } else {
    checks.push({
      name: "adapter",
      status: "fail",
      message: "No adapter configured.",
      remediation: "Configure the in-memory adapter for tests or a project ORM adapter.",
    })
  }

  for (const provider of input.providers ?? []) {
    if (!provider.available && provider.required) {
      checks.push({
        name: `provider:${provider.name}`,
        status: "fail",
        message: `Required provider ${provider.name} is unavailable.`,
        remediation: provider.env
          ? `Set the ${provider.env} environment variable (never commit its value).`
          : `Configure the ${provider.name} provider.`,
      })
    }
  }

  for (const quota of input.quotas ?? []) {
    if (quota.used >= quota.limit) {
      checks.push({
        name: `quota:${quota.dimension}`,
        status: "warn",
        message: `Quota ${quota.dimension} reached (${quota.used}/${quota.limit}).`,
        remediation: "Raise the quota or reduce usage.",
      })
    }
  }

  const compatibility = checkCompatibility(input.expectedContractVersion, input.contractVersion)
  checks.push({
    name: "compatibility",
    status: compatibility.compatible ? "pass" : "fail",
    message: compatibility.message,
    remediation: compatibility.compatible ? undefined : `Follow the migration guide: ${MIGRATION_GUIDE_URL}`,
  })

  const status: StudioHealthReport["status"] = checks.some((check) => check.status === "fail")
    ? "unhealthy"
    : checks.some((check) => check.status === "warn")
      ? "degraded"
      : "healthy"

  return {
    status,
    healthy: status !== "unhealthy",
    checks,
    activeCapabilities: input.health.capabilities,
    adapterVersion: input.adapter?.version ?? null,
    pendingMigrations: pendingMigrations.map((migration) => ({id: migration.id, name: migration.name})),
    compatibility,
    generatedAt: new Date(now()).toISOString(),
  }
}
