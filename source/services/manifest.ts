import {enabledCapabilities} from "../config.ts"
import type {StudioConfig, StudioManifest, StudioPrincipal, StudioResource} from "../types.ts"
import {CONTRACT_VERSION} from "../types.ts"

export interface ManifestSource {
  resources: StudioResource[]
  routes: Array<Record<string, any>>
  plugins: Array<Record<string, any>>
  framework?: Record<string, unknown>
  contracts?: Record<string, unknown>
  injection?: Record<string, unknown>
  events?: string[]
  cqrs?: Record<string, unknown>
  queues?: string[]
  hooks?: string[]
}

export class ManifestService {
  private readonly source: ManifestSource

  constructor(
    private readonly config: StudioConfig,
    source: Partial<ManifestSource> = {},
  ) {
    this.source = {
      resources: source.resources ?? [],
      routes: source.routes ?? [],
      plugins: source.plugins ?? [],
      framework: source.framework,
      contracts: source.contracts,
      injection: source.injection,
      events: source.events,
      cqrs: source.cqrs,
      queues: source.queues,
      hooks: source.hooks,
    }
  }

  setSource(patch: Partial<ManifestSource>): void {
    Object.assign(this.source, patch)
  }

  setResources(resources: StudioResource[]): void {
    this.source.resources = resources
  }

  build(principal?: StudioPrincipal): StudioManifest {
    const resources = principal
      ? this.source.resources.filter((resource) => this.canSee(principal, resource))
      : this.source.resources
    return {
      schemaVersion: CONTRACT_VERSION,
      framework: {
        name: "@raiton/studio",
        basePath: this.config.basePath,
        ...(this.source.framework ?? {}),
      },
      resources: resources.map((resource) => structuredClone(resource)),
      routes: structuredClone(this.source.routes),
      plugins: structuredClone(this.source.plugins),
      capabilities: enabledCapabilities(this.config),
      contracts: structuredClone(this.source.contracts ?? {}),
      injection: structuredClone(this.source.injection ?? {}),
      events: [...(this.source.events ?? [])],
      cqrs: structuredClone(this.source.cqrs ?? {}),
      queues: [...(this.source.queues ?? [])],
      hooks: [...(this.source.hooks ?? [])],
    }
  }

  private canSee(principal: StudioPrincipal, resource: StudioResource): boolean {
    if (resource.permissions.length === 0) return true
    if (principal.scopes.includes("studio:admin") || principal.scopes.includes("*")) return true
    return resource.permissions.some((scope) => principal.scopes.includes(scope))
  }
}
