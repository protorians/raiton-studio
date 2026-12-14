export interface ParsedMetric {
  name: string
  labels: Record<string, string>
  value: number
  timestamp?: number
}

function parseLabels(raw: string): Record<string, string> {
  const labels: Record<string, string> = {}
  const regex = /([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*"((?:[^"\\]|\\.)*)"/g
  let match = regex.exec(raw)
  while (match) {
    labels[match[1]!] = match[2]!.replace(/\\"/g, '"').replace(/\\\\/g, "\\")
    match = regex.exec(raw)
  }
  return labels
}

/** Parses Prometheus exposition text format without any external dependency. */
export function parsePrometheus(input: string): ParsedMetric[] {
  const metrics: ParsedMetric[] = []
  for (const rawLine of input.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith("#")) continue
    const match = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{([^}]*)\})?\s+([^\s]+)(?:\s+(\d+))?$/.exec(line)
    if (!match) continue
    const value = Number(match[3])
    if (!Number.isFinite(value)) continue
    metrics.push({
      name: match[1]!,
      labels: match[2] ? parseLabels(match[2]) : {},
      value,
      timestamp: match[4] ? Number(match[4]) : undefined,
    })
  }
  return metrics
}

export function histogramQuantile(buckets: Array<{le: number; count: number}>, quantile: number): number {
  if (buckets.length === 0) return 0
  const sorted = [...buckets].sort((a, b) => a.le - b.le)
  const total = sorted[sorted.length - 1]!.count
  if (total <= 0) return 0
  const target = total * quantile
  let previousCount = 0
  let previousLe = 0
  for (const bucket of sorted) {
    if (bucket.count >= target) {
      if (!Number.isFinite(bucket.le)) return previousLe
      const span = bucket.count - previousCount
      if (span <= 0) return bucket.le
      const fraction = (target - previousCount) / span
      return previousLe + (bucket.le - previousLe) * fraction
    }
    previousCount = bucket.count
    previousLe = bucket.le
  }
  return sorted[sorted.length - 1]!.le
}

export function buildMetricsWindow(metrics: ParsedMetric[], timestamp: string): import("../types.ts").MetricsWindow {
  const byName = (name: string) => metrics.filter((metric) => metric.name === name)
  const sum = (name: string) => byName(name).reduce((total, metric) => total + metric.value, 0)
  const requestsTotal = sum("http_requests_total") || sum("raiton_http_requests_total")
  const errors = metrics
    .filter((metric) => metric.name.endsWith("http_requests_total") && Number(metric.labels.status ?? 0) >= 500)
    .reduce((total, metric) => total + metric.value, 0)
  const durationBuckets = metrics
    .filter((metric) => metric.name.endsWith("http_request_duration_seconds_bucket") && metric.labels.le !== undefined)
    .map((metric) => ({
      le: metric.labels.le === "+Inf" ? Number.POSITIVE_INFINITY : Number(metric.labels.le),
      count: metric.value,
    }))
  const p50 = histogramQuantile(durationBuckets, 0.5) * 1_000
  const p95 = histogramQuantile(durationBuckets, 0.95) * 1_000
  const p99 = histogramQuantile(durationBuckets, 0.99) * 1_000
  const routeNames = new Set<string>()
  for (const metric of metrics) {
    if (metric.labels.route) routeNames.add(metric.labels.route)
  }
  const routes = [...routeNames].map((route) => {
    const routeTotal = metrics
      .filter((metric) => metric.name.endsWith("http_requests_total") && metric.labels.route === route)
      .reduce((total, metric) => total + metric.value, 0)
    const routeErrors = metrics
      .filter(
        (metric) =>
          metric.name.endsWith("http_requests_total") &&
          metric.labels.route === route &&
          Number(metric.labels.status ?? 0) >= 500,
      )
      .reduce((total, metric) => total + metric.value, 0)
    return {route, requests: routeTotal, errors: routeErrors, p50, p95, p99}
  })
  return {
    timestamp,
    requestsTotal,
    requestsPerSecond: sum("http_requests_per_second") || sum("raiton_http_requests_per_second"),
    latencyP50: p50,
    latencyP95: p95,
    latencyP99: p99,
    errorRate: requestsTotal > 0 ? errors / requestsTotal : 0,
    saturation: sum("process_cpu_utilization") || sum("raiton_saturation"),
    routes,
  }
}
