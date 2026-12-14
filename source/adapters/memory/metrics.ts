import type {MetricsAdapter} from "../../ports/metrics.ts"
import type {MetricsWindow} from "../../types.ts"

export class MemoryMetricsAdapter implements MetricsAdapter {
  private readonly windows: MetricsWindow[] = []
  private readonly maxPoints: number

  constructor(
    fixture: MetricsWindow[] = [],
    private readonly now: () => number = () => Date.now(),
    options: {maxPoints?: number} = {},
  ) {
    this.maxPoints = options.maxPoints ?? 1_800
    for (const window of fixture) this.push(window)
  }

  push(window: MetricsWindow): void {
    this.windows.push(structuredClone(window))
    this.windows.sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1))
    while (this.windows.length > this.maxPoints) this.windows.shift()
  }

  record(input: Partial<MetricsWindow> & {timestamp?: string}): MetricsWindow {
    const window: MetricsWindow = {
      timestamp: input.timestamp ?? new Date(this.now()).toISOString(),
      requestsTotal: input.requestsTotal ?? 0,
      requestsPerSecond: input.requestsPerSecond ?? 0,
      latencyP50: input.latencyP50 ?? 0,
      latencyP95: input.latencyP95 ?? 0,
      latencyP99: input.latencyP99 ?? 0,
      errorRate: input.errorRate ?? 0,
      saturation: input.saturation ?? 0,
      routes: input.routes ?? [],
    }
    this.push(window)
    return structuredClone(window)
  }

  scrape(): MetricsWindow {
    const latest = this.windows[this.windows.length - 1]
    if (latest) return structuredClone(latest)
    return {
      timestamp: new Date(this.now()).toISOString(),
      requestsTotal: 0,
      requestsPerSecond: 0,
      latencyP50: 0,
      latencyP95: 0,
      latencyP99: 0,
      errorRate: 0,
      saturation: 0,
      routes: [],
    }
  }

  history(minutes: number): MetricsWindow[] {
    const cutoff = this.now() - Math.max(1, minutes) * 60_000
    return this.windows.filter((window) => Date.parse(window.timestamp) >= cutoff).map((w) => structuredClone(w))
  }
}
