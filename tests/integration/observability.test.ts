import {describe, expect, it} from "bun:test"
import {MemoryDatabaseAdapter} from "../../source/adapters/memory/database.ts"
import {MemoryInspectorAdapter} from "../../source/adapters/memory/inspectors.ts"
import {MemoryMetricsAdapter} from "../../source/adapters/memory/metrics.ts"
import {createTestApp} from "../helpers.ts"

function observabilityApp(options: {enabled?: boolean; fetchText?: boolean} = {}) {
  const now = () => Date.parse("2026-01-01T00:10:00.000Z")
  let scrapes = 0
  const metrics = new MemoryMetricsAdapter(
    [
      {
        timestamp: "2026-01-01T00:09:00.000Z",
        requestsTotal: 100,
        requestsPerSecond: 10,
        latencyP50: 5,
        latencyP95: 25,
        latencyP99: 60,
        errorRate: 0.02,
        saturation: 0.4,
        routes: [{route: "/orders", requests: 100, errors: 2, p50: 5, p95: 25, p99: 60}],
      },
    ],
    now,
  )
  const originalScrape = metrics.scrape.bind(metrics)
  metrics.scrape = () => {
    scrapes += 1
    return originalScrape()
  }
  const inspectors = new MemoryInspectorAdapter({
    jobs: [
      {
        id: "w",
        queue: "mail",
        name: "send",
        status: "waiting",
        attempts: 0,
        maxAttempts: 3,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ],
  })
  const database = new MemoryDatabaseAdapter({
    tables: [
      {
        name: "orders",
        columns: [{name: "id", type: "string", nullable: false}],
        primaryKey: ["id"],
        foreignKeys: [],
        indexes: [],
        rowCount: 42,
        sizeBytes: 1024,
      },
    ],
    rows: {orders: []},
  })
  return {
    app: createTestApp(
      {observability: {scrapeIntervalMs: 5_000, historyMinutes: 15}},
      {
        metrics,
        inspectors,
        database,
        now,
        observabilityEnabled: options.enabled ?? true,
        fetchMetricsText: options.fetchText ? () => `http_requests_total{route="/orders",status="200"} 7` : undefined,
      },
    ),
    scrapes: () => scrapes,
  }
}

describe("US9 in-memory observability", () => {
  it("returns performance summary, bounded windows and storage snapshot", async () => {
    const {app} = observabilityApp()
    const summary = await (await app.api("/observability/summary")).json()
    expect(summary.observabilityEnabled).toBe(true)
    expect(summary.performance.requestsPerSecond).toBe(10)
    expect(summary.storage.queues[0]).toMatchObject({queue: "mail", waiting: 1})
    expect(summary.storage.database[0]).toMatchObject({table: "orders", rows: 42})
    expect(summary.storage.process.memoryBytes).toBeGreaterThan(0)
    const metrics = await (await app.api("/observability/metrics?range=15m")).json()
    expect(Array.isArray(metrics)).toBe(true)
    const storage = await (await app.api("/observability/storage")).json()
    expect(storage.cache).toEqual({hits: 0, misses: 0, keys: 0})
  })

  it("parses scraped Prometheus text without external backend", async () => {
    const {app} = observabilityApp({fetchText: true})
    const summary = await (await app.api("/observability/summary")).json()
    expect(summary.performance.requestsTotal).toBe(7)
  })

  it("mounts no observability route when the capability is disabled", async () => {
    const app = createTestApp({capabilities: {observability: false}})
    const response = await app.api("/observability/summary")
    expect(response.status).toBe(404)
    expect((await response.json()).code).toBe("STUDIO_CAPABILITY_DISABLED")
  })

  it("does not scrape or compute when host observability is off", async () => {
    const {app, scrapes} = observabilityApp({enabled: false})
    const summary = await (await app.api("/observability/summary")).json()
    expect(summary).toMatchObject({performance: null, storage: null, observabilityEnabled: false})
    expect(scrapes()).toBe(0)
    const metrics = await (await app.api("/observability/metrics")).json()
    expect(metrics).toEqual([])
  })
})
