import {fireEvent, render, screen, waitFor} from "@testing-library/react"
import {afterEach, describe, expect, it, vi} from "vitest"
import {ObservabilityView} from "./observability-view.tsx"

const metricsWindow = (timestamp: string, rps: number, p95: number) => ({
  timestamp,
  requestsTotal: 100,
  requestsPerSecond: rps,
  latencyP50: 4,
  latencyP95: p95,
  latencyP99: p95 * 2,
  errorRate: 0.01,
  saturation: 0.5,
  routes: [
    {route: "/orders", requests: 80, errors: 1, p50: 4, p95, p99: p95 * 2},
    {route: "/health", requests: 20, errors: 0, p50: 1, p95: 2, p99: 4},
  ],
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function setup(observabilityEnabled = true) {
  const calls: string[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      calls.push(url)
      const respond = (data: unknown) =>
        new Response(JSON.stringify(data), {status: 200, headers: {"Content-Type": "application/json"}})
      if (url.includes("/observability/summary")) {
        return respond({
          generatedAt: "2026-01-01T00:10:00.000Z",
          observabilityEnabled,
          performance: observabilityEnabled ? metricsWindow("2026-01-01T00:09:00.000Z", 12.5, 30) : null,
          storage: observabilityEnabled
            ? {
                timestamp: "2026-01-01T00:10:00.000Z",
                database: [{table: "orders", rows: 42, bytes: 2048}],
                queues: [{queue: "mail", waiting: 1, active: 0, failed: 2, dlq: 1}],
                cache: {hits: 3, misses: 1, keys: 2},
                files: {files: 4, bytes: 1024, quota: 4096},
                process: {memoryBytes: 1024, cpuPercent: 2, uptimeSeconds: 60},
              }
            : null,
        })
      }
      if (url.includes("/observability/metrics")) {
        return respond(
          observabilityEnabled
            ? [metricsWindow("2026-01-01T00:08:00.000Z", 10, 20), metricsWindow("2026-01-01T00:09:00.000Z", 12.5, 30)]
            : [],
        )
      }
      if (url.includes("/observability/storage")) {
        return respond({
          timestamp: "2026-01-01T00:10:00.000Z",
          database: [{table: "orders", rows: 42, bytes: 2048}],
          queues: [{queue: "mail", waiting: 1, active: 0, failed: 2, dlq: 1}],
          cache: {hits: 3, misses: 1, keys: 2},
          files: {files: 4, bytes: 1024, quota: 4096},
          process: {memoryBytes: 1024, cpuPercent: 2, uptimeSeconds: 60},
        })
      }
      return respond({})
    }),
  )
  return calls
}

describe("observability view", () => {
  it("shows performance, routes and storage and switches the range", async () => {
    const calls = setup()
    render(<ObservabilityView locale="en" />)
    expect(await screen.findByText("12.50 req/s")).toBeTruthy()
    expect(screen.getByText(/p95 30ms/)).toBeTruthy()
    expect(
      screen.getByText(
        (_, element) => element?.tagName === "SPAN" && element.textContent?.includes("42 rows") === true,
      ),
    ).toBeTruthy()
    expect(
      screen.getByText((_, element) => element?.tagName === "P" && element.textContent?.includes("Hits: 3") === true),
    ).toBeTruthy()
    expect(screen.getAllByText("orders", {selector: "span"})).toHaveLength(1)

    fireEvent.change(screen.getByLabelText("Range"), {target: {value: "5m"}})
    await waitFor(() => expect(calls.some((url) => url.includes("range=5m"))).toBe(true))

    fireEvent.change(screen.getByLabelText("Filter by route"), {target: {value: "orders"}})
    expect(screen.getByText("/orders")).toBeTruthy()
    expect(screen.queryByText("/health")).toBeNull()
  })

  it("stays disabled without scraping when host observability is off", async () => {
    const calls = setup(false)
    render(<ObservabilityView locale="en" />)
    expect(await screen.findByText(/Observability is disabled/)).toBeTruthy()
    expect(calls.some((url) => url.includes("/observability/summary"))).toBe(true)
  })
})
