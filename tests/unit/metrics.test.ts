import {describe, expect, it} from "bun:test"
import {MemoryMetricsAdapter} from "../../source/adapters/memory/metrics.ts"
import {buildMetricsWindow, histogramQuantile, parsePrometheus} from "../../source/services/metrics-parser.ts"
import {MetricsScraper, MetricsWindowBuffer} from "../../source/services/metrics-window.ts"

describe("Prometheus parser and metrics ring buffer", () => {
  it("parses counters, labels and histograms", () => {
    const text = `
# HELP http_requests_total Total requests
http_requests_total{route="/orders",status="200"} 12
http_requests_total{route="/orders",status="500"} 2
http_request_duration_seconds_bucket{le="0.1"} 8
http_request_duration_seconds_bucket{le="0.5"} 14
http_request_duration_seconds_bucket{le="+Inf"} 14
`
    const metrics = parsePrometheus(text)
    expect(metrics).toHaveLength(5)
    expect(metrics[0]).toMatchObject({
      name: "http_requests_total",
      labels: {route: "/orders", status: "200"},
      value: 12,
    })
    const window = buildMetricsWindow(metrics, "2026-01-01T00:00:00.000Z")
    expect(window.requestsTotal).toBe(14)
    expect(window.routes[0]?.requests).toBe(14)
    expect(window.routes[0]?.errors).toBe(2)
    expect(window.latencyP50).toBeGreaterThan(0)
  })

  it("interpolates histogram quantiles and handles empty buckets", () => {
    expect(histogramQuantile([], 0.5)).toBe(0)
    expect(
      histogramQuantile(
        [
          {le: 0.1, count: 5},
          {le: 0.2, count: 10},
        ],
        0.5,
      ),
    ).toBeCloseTo(0.1)
    expect(
      histogramQuantile(
        [
          {le: 0.1, count: 0},
          {le: 0.2, count: 10},
        ],
        0.9,
      ),
    ).toBeCloseTo(0.19, 2)
  })

  it("keeps a bounded window and prunes old points", () => {
    const now = Date.parse("2026-01-01T00:15:00.000Z")
    const buffer = new MetricsWindowBuffer({historyMinutes: 15, maxPoints: 3, now: () => now})
    for (let minute = 0; minute <= 20; minute += 1) {
      buffer.push({
        timestamp: new Date(Date.parse("2026-01-01T00:00:00.000Z") + minute * 60_000).toISOString(),
        requestsTotal: minute,
        requestsPerSecond: 1,
        latencyP50: 1,
        latencyP95: 2,
        latencyP99: 3,
        errorRate: 0,
        saturation: 0,
        routes: [],
      })
    }
    expect(buffer.size).toBeLessThanOrEqual(3)
    expect(buffer.window(15, now).every((window) => Date.parse(window.timestamp) >= now - 15 * 60_000)).toBe(true)
  })

  it("scrapes from Prometheus text when available, else from the adapter", async () => {
    const adapter = new MemoryMetricsAdapter()
    const buffer = new MetricsWindowBuffer({historyMinutes: 15})
    const scraper = new MetricsScraper(adapter, buffer, () => `http_requests_total{route="/a",status="200"} 3`)
    const window = await scraper.scrape()
    expect(window.requestsTotal).toBe(3)
    expect(buffer.size).toBe(1)
    const fallback = new MetricsScraper(adapter, new MetricsWindowBuffer(), () => null)
    expect((await fallback.scrape()).requestsTotal).toBe(0)
  })
})
