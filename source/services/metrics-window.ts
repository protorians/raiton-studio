import type {MetricsAdapter} from "../ports/metrics.ts"
import type {MetricsWindow} from "../types.ts"
import {buildMetricsWindow, parsePrometheus} from "./metrics-parser.ts"

/** Bounded in-memory ring buffer (15 minutes by default). */
export class MetricsWindowBuffer {
  private readonly windows: MetricsWindow[] = []
  private readonly maxPoints: number
  private readonly maxAgeMs: number

  constructor(options: {maxPoints?: number; historyMinutes?: number; now?: () => number} = {}) {
    this.maxPoints = options.maxPoints ?? 1_800
    this.maxAgeMs = (options.historyMinutes ?? 15) * 60_000
  }

  push(window: MetricsWindow): void {
    this.windows.push(structuredClone(window))
    this.windows.sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1))
    this.prune(Date.parse(window.timestamp))
  }

  ingestPrometheus(text: string, timestamp: string, now = Date.parse(timestamp)): MetricsWindow {
    const window = buildMetricsWindow(parsePrometheus(text), timestamp)
    this.windows.push(window)
    this.windows.sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1))
    this.prune(now)
    return structuredClone(window)
  }

  private prune(now: number): void {
    const cutoff = now - this.maxAgeMs
    while (
      this.windows.length > this.maxPoints ||
      (this.windows[0] && Date.parse(this.windows[0].timestamp) < cutoff)
    ) {
      this.windows.shift()
    }
  }

  window(minutes: number, now: number = Date.now()): MetricsWindow[] {
    const cutoff = now - Math.min(minutes, this.maxAgeMs / 60_000) * 60_000
    return this.windows
      .filter((window) => Date.parse(window.timestamp) >= cutoff)
      .map((window) => structuredClone(window))
  }

  latest(): MetricsWindow | null {
    const latest = this.windows[this.windows.length - 1]
    return latest ? structuredClone(latest) : null
  }

  get size(): number {
    return this.windows.length
  }
}

export class MetricsScraper {
  constructor(
    private readonly adapter: MetricsAdapter,
    private readonly buffer: MetricsWindowBuffer,
    private readonly fetchMetricsText?: () => Promise<string | null> | string | null,
  ) {}

  async scrape(): Promise<MetricsWindow> {
    const text = this.fetchMetricsText ? await this.fetchMetricsText() : null
    if (text) {
      return this.buffer.ingestPrometheus(text, new Date().toISOString())
    }
    const window = await this.adapter.scrape()
    this.buffer.push(window)
    return structuredClone(window)
  }

  async history(minutes: number): Promise<MetricsWindow[]> {
    const buffered = this.buffer.window(minutes)
    if (buffered.length > 0) return buffered
    return this.adapter.history(minutes)
  }
}
