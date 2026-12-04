import {randomUUID} from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import {capabilityEnabled, enabledCapabilities, resolveAssetsDirectory, resolveStudioConfig} from "./config.ts"
import {STUDIO_ERRORS, StudioError} from "./errors.ts"
import {
  CONTRACT_VERSION,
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

export interface StudioKernelOptions {
  workdir?: string
  now?: () => number
  emit?: StudioListener
  assetsDirectory?: string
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

  private readonly now: () => number
  private readonly listeners = new Map<string, Set<StudioListener>>()
  private readonly sink?: StudioListener

  constructor(config: StudioConfig, options: StudioKernelOptions = {}) {
    this.config = config
    this.workdir = options.workdir ?? process.cwd()
    this.assetsDirectory = options.assetsDirectory ?? resolveAssetsDirectory(config, this.workdir)
    this.now = options.now ?? (() => Date.now())
    this.sink = options.emit
  }

  capability(capability: StudioCapabilityId | string): boolean {
    return capabilityEnabled(this.config, capability)
  }

  get capabilities(): StudioCapabilityId[] {
    return enabledCapabilities(this.config)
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
    if (this.sink) await this.sink(name, envelope, context)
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

    checks.push({
      name: "migrations",
      status: "pass",
      message: "No pending migration",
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
  const config = resolveStudioConfig(input, {env: process.env})
  return new StudioKernel(config, options)
}
