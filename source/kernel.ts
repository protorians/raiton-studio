import {randomUUID} from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import {capabilityEnabled, enabledCapabilities, resolveAssetsDirectory, resolveStudioConfig} from "./config.ts"
import {STUDIO_ERRORS, StudioError} from "./errors.ts"
import {checkCompatibility} from "./services/compatibility.ts"
import {type DiagnosticReport, runDiagnostics} from "./services/diagnostics.ts"
import {type StudioServiceOptions, StudioServices} from "./services/index.ts"
import type {ResourceRegistration} from "./services/resources.ts"
import type {SeedPackDefinition} from "./services/seeds.ts"
import {
  CONTRACT_VERSION,
  type RoutePipeline,
  STUDIO_VERSION,
  type StudioCapabilityId,
  type StudioCheck,
  type StudioConfig,
  type StudioEventContext,
  type StudioHealthReport,
} from "./types.ts"

export type StudioListener = (
  name: string,
  payload: Record<string, unknown>,
  context?: StudioEventContext,
) => void | Promise<void>

export interface StudioKernelOptions extends StudioServiceOptions {
  migrations?: Array<{id: string; name: string; pending: boolean; sql?: string}>
  adapter?: {name: string; version?: string; operations?: string[]; required?: string[]}
  providers?: Array<{name: string; available: boolean; env?: string; required?: boolean}>
  quotas?: Array<{dimension: string; used: number; limit: number}>
  contractVersion?: string
  expectedContractVersion?: string
}

export class StudioRuntime {
  private static currentKernel: StudioKernel | null = null

  static use(kernel: StudioKernel | null): void {
    StudioRuntime.currentKernel = kernel
  }

  static get current(): StudioKernel | null {
    return StudioRuntime.currentKernel
  }

  static require(): StudioKernel {
    if (!StudioRuntime.currentKernel) {
      throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {
        hint: "Mount StudioPlugin or call StudioRuntime.use(kernel).",
      })
    }
    return StudioRuntime.currentKernel
  }

  static reset(): void {
    StudioRuntime.currentKernel = null
  }
}

export class StudioKernel {
  readonly config: StudioConfig
  readonly workdir: string
  readonly assetsDirectory: string
  readonly services: StudioServices
  readonly now: () => number

  private readonly listeners = new Map<string, Set<StudioListener>>()
  private readonly options: StudioKernelOptions

  constructor(config: StudioConfig, options: StudioKernelOptions = {}) {
    this.config = config
    this.workdir = options.workdir ?? process.cwd()
    this.assetsDirectory = options.assetsDirectory ?? resolveAssetsDirectory(config, this.workdir)
    this.now = options.now ?? (() => Date.now())
    this.options = options
    const {emit: _emit, workdir: _workdir, now: _now, assetsDirectory: _assetsDirectory, ...serviceOptions} = options
    this.services = new StudioServices(config, {
      ...serviceOptions,
      workdir: this.workdir,
      now: this.now,
      assetsDirectory: this.assetsDirectory,
      emit: async (name, payload, context) => {
        await this.emit(name, payload, context)
      },
    })
  }

  get frameworkVersion(): string {
    return this.services.frameworkVersion
  }

  capability(capability: StudioCapabilityId | string): boolean {
    return capabilityEnabled(this.config, capability)
  }

  get capabilities(): StudioCapabilityId[] {
    return enabledCapabilities(this.config)
  }

  registerResource(registration: ResourceRegistration): void {
    this.services.registerResource(registration)
  }

  registerSeed(definition: SeedPackDefinition): void {
    this.services.registerSeed(definition)
  }

  setPipelines(pipelines: RoutePipeline[]): void {
    this.services.setPipelines(pipelines)
  }

  on(name: string, listener: StudioListener): () => void {
    const listeners = this.listeners.get(name) ?? new Set<StudioListener>()
    listeners.add(listener)
    this.listeners.set(name, listeners)
    return () => listeners.delete(listener)
  }

  async emit(name: string, payload: Record<string, unknown>, context?: StudioEventContext): Promise<void> {
    const envelope = {
      eventId: randomUUID(),
      occurredAt: new Date(this.now()).toISOString(),
      tenantId: context?.tenantId,
      actorId: context?.actorId,
      correlationId: context?.correlationId,
      ...payload,
    }
    for (const listener of this.listeners.get(name) ?? []) {
      await listener(name, envelope, context)
    }
    if (this.options.emit) await this.options.emit(name, envelope, context)
  }

  /**
   * Full diagnostic report shared by `raiton studio doctor` and `GET /diagnostics`.
   * Pending migrations are reported but never applied.
   */
  async diagnostics(): Promise<DiagnosticReport> {
    const health = await this.health()
    return runDiagnostics(
      {
        health,
        environment: this.services.environment,
        adapter: this.options.adapter ?? {name: "memory", version: STUDIO_VERSION},
        migrations: this.options.migrations,
        providers: this.options.providers,
        quotas: this.options.quotas,
        contractVersion: this.options.contractVersion,
        expectedContractVersion: this.options.expectedContractVersion,
      },
      this.now,
    )
  }

  async health(): Promise<StudioHealthReport> {
    const checks: StudioCheck[] = []
    const indexFile = path.join(this.assetsDirectory, "index.html")
    const assetsAvailable = fs.existsSync(indexFile)

    checks.push({
      name: "config",
      status: this.config.basePath.startsWith("/") ? "pass" : "fail",
      message: `Base path ${this.config.basePath}`,
      remediation: this.config.basePath.startsWith("/") ? undefined : "Use an absolute base path starting with '/'.",
    })

    checks.push({
      name: "auth",
      status: "pass",
      message: this.config.auth.mode === "bearer" ? "Bearer tokens" : "Loopback bypass (development only)",
    })

    checks.push({
      name: "assets",
      status: assetsAvailable ? "pass" : "warn",
      message: assetsAvailable
        ? `UI assets found in ${this.assetsDirectory}`
        : `UI assets are missing from ${this.assetsDirectory}`,
      remediation: assetsAvailable ? undefined : "Run `bun run build:ui` before serving Studio.",
    })

    checks.push({
      name: "capabilities",
      status: this.capabilities.length > 0 ? "pass" : "warn",
      message:
        this.capabilities.length > 0 ? `${this.capabilities.length} capability(ies) enabled` : "No capability enabled",
      remediation: this.capabilities.length > 0 ? undefined : "Enable at least `crud` in the configuration.",
    })

    const pendingMigrations = (this.options.migrations ?? []).filter((migration) => migration.pending)
    checks.push({
      name: "migrations",
      status: pendingMigrations.length > 0 ? "warn" : "pass",
      message:
        pendingMigrations.length > 0
          ? `${pendingMigrations.length} migration(s) pending: ${pendingMigrations.map((m) => m.id).join(", ")}`
          : "No pending migration",
      remediation:
        pendingMigrations.length > 0
          ? "Review the migration plan; Studio never applies migrations automatically in production."
          : undefined,
    })

    if (this.options.adapter) {
      const adapter = this.options.adapter
      const missing = (adapter.required ?? []).filter((operation) => !(adapter.operations ?? []).includes(operation))
      checks.push({
        name: "adapter",
        status: missing.length > 0 ? "fail" : "pass",
        message:
          missing.length > 0
            ? `Adapter ${adapter.name} is missing operations: ${missing.join(", ")}`
            : `Adapter ${adapter.name}${adapter.version ? ` v${adapter.version}` : ""} is ready.`,
        remediation:
          missing.length > 0 ? "Implement the missing adapter operations before serving traffic." : undefined,
      })
    }

    for (const provider of this.options.providers ?? []) {
      if (provider.required) {
        checks.push({
          name: `provider:${provider.name}`,
          status: provider.available ? "pass" : "fail",
          message: provider.available
            ? `Provider ${provider.name} is available.`
            : `Required provider ${provider.name} is unavailable.`,
          remediation: provider.available
            ? undefined
            : provider.env
              ? `Set ${provider.env} in the server environment.`
              : `Configure the ${provider.name} provider.`,
        })
      }
    }

    for (const quota of this.options.quotas ?? []) {
      if (quota.used >= quota.limit) {
        checks.push({
          name: `quota:${quota.dimension}`,
          status: "warn",
          message: `Quota ${quota.dimension} reached (${quota.used}/${quota.limit}).`,
          remediation: "Raise the quota or reduce usage.",
        })
      }
    }

    const compatibility = checkCompatibility(
      this.options.expectedContractVersion,
      this.options.contractVersion ?? CONTRACT_VERSION,
    )
    checks.push({
      name: "compatibility",
      status: compatibility.compatible ? "pass" : "fail",
      message: compatibility.message,
      remediation: compatibility.compatible ? undefined : `Follow the migration guide: ${compatibility.migrationGuide}`,
    })

    const status = checks.some((check) => check.status === "fail")
      ? "unhealthy"
      : checks.some((check) => check.status === "warn")
        ? "degraded"
        : "healthy"

    return {
      status,
      enabled: this.config.enabled,
      version: STUDIO_VERSION,
      contractVersion: CONTRACT_VERSION,
      basePath: this.config.basePath,
      auth: {...this.config.auth},
      capabilities: this.capabilities,
      assets: {
        directory: this.assetsDirectory,
        available: assetsAvailable,
      },
      checks,
    }
  }
}

export interface CreateStudioKernelOptions extends StudioKernelOptions {
  allowUnimplemented?: boolean
}

export function createStudioKernel(
  input: Parameters<typeof resolveStudioConfig>[0] = {},
  options: CreateStudioKernelOptions = {},
): StudioKernel {
  const env = (options as any).env ?? process.env
  const config = resolveStudioConfig(input, {env})
  return new StudioKernel(config, options)
}
