import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import type {ProjectDatabaseInspector} from "../ports/database.ts"
import type {InspectorAdapter} from "../ports/inspectors.ts"
import type {MetricsAdapter, StorageAdapter} from "../ports/metrics.ts"
import {type MetricsWindow, STUDIO_SCOPES, type StorageSnapshot, type StudioPrincipal} from "../types.ts"
import {hasScope} from "./auth.ts"
import {MetricsScraper, MetricsWindowBuffer} from "./metrics-window.ts"

export interface ObservabilitySummary {
  generatedAt: string
  performance: MetricsWindow | null
  storage: StorageSnapshot | null
  observabilityEnabled: boolean
}

export class ObservabilityService {
  private readonly buffer: MetricsWindowBuffer
  private readonly scraper: MetricsScraper

  constructor(
    private readonly metrics: MetricsAdapter | null,
    private readonly inspectors: InspectorAdapter,
    private readonly database: ProjectDatabaseInspector | null,
    private readonly storageAdapter: StorageAdapter | null,
    private readonly config: {
      scrapeIntervalMs: number
      historyMinutes: number
      enabled: boolean
      now?: () => number
    },
    fetchMetricsText?: () => Promise<string | null> | string | null,
  ) {
    this.buffer = new MetricsWindowBuffer({
      historyMinutes: config.historyMinutes,
      now: config.now,
    })
    this.scraper = new MetricsScraper(
      metrics ?? {
        scrape: () => ({
          timestamp: new Date((config.now ?? Date.now)()).toISOString(),
          requestsTotal: 0,
          requestsPerSecond: 0,
          latencyP50: 0,
          latencyP95: 0,
          latencyP99: 0,
          errorRate: 0,
          saturation: 0,
          routes: [],
        }),
        history: () => [],
      },
      this.buffer,
      config.enabled ? fetchMetricsText : undefined,
    )
  }

  private require(principal: StudioPrincipal): void {
    if (!hasScope(principal, STUDIO_SCOPES.inspect) && !hasScope(principal, STUDIO_SCOPES.read)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.inspect})
    }
  }

  async metricsWindows(minutes: number, principal: StudioPrincipal): Promise<MetricsWindow[]> {
    this.require(principal)
    if (!this.config.enabled || !this.metrics) return []
    return this.scraper.history(minutes)
  }

  async storage(principal: StudioPrincipal): Promise<StorageSnapshot> {
    this.require(principal)
    const now = (this.config.now ?? Date.now)()
    const queues = (await this.inspectors.queues()).map((queue) => ({
      queue: queue.name,
      waiting: queue.waiting,
      active: queue.active,
      failed: queue.failed,
      dlq: queue.dlq,
    }))
    const database = this.database
      ? (await this.database.tables()).map((table) => ({
          table: table.name,
          bytes: table.sizeBytes,
          rows: table.rowCount,
        }))
      : []
    const files = this.storageAdapter ? await this.storageAdapter.stats() : undefined
    const memory = process.memoryUsage()
    return {
      timestamp: new Date(now).toISOString(),
      database,
      queues,
      cache: {hits: 0, misses: 0, keys: 0},
      files,
      process: {
        memoryBytes: memory.heapUsed,
        cpuPercent: 0,
        uptimeSeconds: process.uptime(),
      },
    }
  }

  async summary(principal: StudioPrincipal): Promise<ObservabilitySummary> {
    this.require(principal)
    if (!this.config.enabled) {
      return {
        generatedAt: new Date().toISOString(),
        performance: null,
        storage: null,
        observabilityEnabled: false,
      }
    }
    const performance = this.metrics ? await this.scraper.scrape().catch(() => this.buffer.latest()) : null
    const storage = await this.storage(principal).catch(() => null)
    return {
      generatedAt: new Date().toISOString(),
      performance,
      storage,
      observabilityEnabled: true,
    }
  }
}
