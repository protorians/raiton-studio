import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import type {ProjectRegistryEntry, ProjectSummary} from "../types.ts"
import type {HubRegistryService} from "./hub-registry.ts"

export interface HubHealthOptions {
  timeoutMs?: number
  concurrency?: number
  cacheTtlMs?: number
  now?: () => number
  fetch?: typeof fetch
  env?: NodeJS.ProcessEnv
  /** Optional solver used to resolve the token reference server-side. */
  resolveToken?: (tokenEnv: string) => string | undefined
}

export interface HubProjectHealth {
  project: ProjectRegistryEntry
  summary: ProjectSummary | null
  reachable: boolean
  errorCode?: string
  checkedAt: string
  cached: boolean
}

interface CacheEntry {
  expiresAt: number
  value: HubProjectHealth
}

export class HubHealthService {
  private readonly cache = new Map<string, CacheEntry>()
  private readonly timeoutMs: number
  private readonly concurrency: number
  private readonly cacheTtlMs: number

  constructor(
    private readonly registry: HubRegistryService,
    private readonly options: HubHealthOptions = {},
  ) {
    this.timeoutMs = options.timeoutMs ?? 2_000
    this.concurrency = options.concurrency ?? 5
    this.cacheTtlMs = options.cacheTtlMs ?? 15_000
  }

  private now(): number {
    return (this.options.now ?? Date.now)()
  }

  private fetchImpl(): typeof fetch {
    return this.options.fetch ?? fetch
  }

  private tokenFor(project: ProjectRegistryEntry): string | undefined {
    if (!project.tokenEnv) return undefined
    if (this.options.resolveToken) return this.options.resolveToken(project.tokenEnv)
    return (this.options.env ?? process.env)[project.tokenEnv]
  }

  private async checkOne(project: ProjectRegistryEntry, force: boolean): Promise<HubProjectHealth> {
    const now = this.now()
    const cached = this.cache.get(project.id)
    if (!force && cached && cached.expiresAt > now) {
      return {...cached.value, cached: true}
    }
    const checkedAt = new Date(now).toISOString()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeoutMs)
    try {
      const headers: Record<string, string> = {Accept: "application/json"}
      const token = this.tokenFor(project)
      if (token) headers.Authorization = `Bearer ${token}`
      const base = project.url.replace(/\/+$/, "")
      const response = await this.fetchImpl()(`${base}/api/hub/summary`, {
        headers,
        signal: controller.signal,
      })
      if (!response.ok) {
        const value: HubProjectHealth = {
          project,
          summary: null,
          reachable: false,
          errorCode: response.status === 401 ? STUDIO_ERRORS.AUTH_REQUIRED.code : STUDIO_ERRORS.HUB_UNAVAILABLE.code,
          checkedAt,
          cached: false,
        }
        this.cache.set(project.id, {expiresAt: now + this.cacheTtlMs, value})
        return value
      }
      const payload = (await response.json()) as Partial<ProjectSummary>
      const summary: ProjectSummary = {
        project: payload.project ?? project.name,
        environment: payload.environment ?? project.environment,
        studioVersion: payload.studioVersion ?? "unknown",
        raitonVersion: payload.raitonVersion ?? "unknown",
        capabilities: Array.isArray(payload.capabilities) ? payload.capabilities.map(String) : [],
        health:
          payload.health === "ok" || payload.health === "degraded" || payload.health === "down"
            ? payload.health
            : "down",
        lastSeen: checkedAt,
      }
      const value: HubProjectHealth = {project, summary, reachable: true, checkedAt, cached: false}
      this.cache.set(project.id, {expiresAt: now + this.cacheTtlMs, value})
      return value
    } catch {
      const value: HubProjectHealth = {
        project,
        summary: null,
        reachable: false,
        errorCode: STUDIO_ERRORS.HUB_UNAVAILABLE.code,
        checkedAt,
        cached: false,
      }
      this.cache.set(project.id, {expiresAt: now + this.cacheTtlMs, value})
      return value
    } finally {
      clearTimeout(timer)
    }
  }

  async health(force = false): Promise<HubProjectHealth[]> {
    const projects = this.registry.list()
    const results: HubProjectHealth[] = new Array(projects.length)
    let cursor = 0
    const workers = Array.from({length: Math.min(this.concurrency, projects.length)}, async () => {
      while (cursor < projects.length) {
        const index = cursor
        cursor += 1
        results[index] = await this.checkOne(projects[index]!, force)
      }
    })
    await Promise.all(workers)
    return results
  }

  async summary(force = false): Promise<Array<Record<string, unknown>>> {
    const health = await this.health(force)
    return health.map((entry) => ({
      id: entry.project.id,
      name: entry.project.name,
      url: entry.project.url,
      environment: entry.project.environment,
      tags: entry.project.tags,
      reachable: entry.reachable,
      health: entry.summary?.health ?? "down",
      version: entry.summary?.studioVersion ?? null,
      raitonVersion: entry.summary?.raitonVersion ?? null,
      capabilities: entry.summary?.capabilities ?? [],
      errorCode: entry.errorCode ?? null,
      checkedAt: entry.checkedAt,
      cached: entry.cached,
    }))
  }
}
