# In-memory observability

**English** | [Français](./observability.fr.md)

The `observability` capability reads Raiton surfaces (`/metrics`, request journal, queues, cache, process) and keeps a bounded in-memory history. No Prometheus, OTLP or external backend is required.

## Performance

- `MetricsWindow` carries `requestsTotal`, `requestsPerSecond`, latency percentiles (`p50`, `p95`, `p99`), `errorRate`, `saturation` and per-route metrics.
- `parsePrometheus()` parses Prometheus text exposition lines and histograms; `histogramQuantile()` interpolates percentiles.
- `MetricsWindowBuffer` keeps at most `historyMinutes` (15 by default) and a maximum point count; points are pruned on ingest.
- When the host observability is `off` (`observabilityEnabled: false`), no scrape is performed and views return empty payloads with no hot-path cost. When the Studio capability itself is disabled, routes return 404.

## Storage

`StorageSnapshot` aggregates:

- project database tables (rows and bytes from the project inspector);
- queues (waiting, active, failed, DLQ);
- cache counters;
- optional file storage stats (`@raiton/storage` hook);
- process memory and uptime.

## Endpoints

| Method | Path | Notes |
|---|---|---|
| `GET` | `/api/observability/summary` | Performance + storage summary |
| `GET` | `/api/observability/metrics?range=5m\|15m` | Bounded windows |
| `GET` | `/api/observability/storage` | Storage snapshot |
| `GET` | `/api/observability/metrics/stream` | SSE `metric` + `heartbeat` |
| `GET` | `/api/observability/logs/stream` | SSE redacted logs |

Logs and payloads are redacted before serialization; secrets are never emitted.
