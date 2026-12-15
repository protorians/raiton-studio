import {Activity, Clock, Database, Layers, Sliders, Zap} from "lucide-react"
import {useCallback, useEffect, useMemo, useState} from "react"
import {apiGet} from "../../api/client.ts"
import {FilterToolbar} from "../../components/arc/index.ts"
import {DetailSheet} from "../../components/detail-sheet.tsx"
import {
  EmptyState,
  JsonViewer,
  ResourceProgress,
  SearchField,
  SectionCard,
  Sparkline,
  StatusBadge,
} from "../../components/overtrue/index.ts"
import {
  Alert,
  AlertDescription,
  Button,
  Label,
  NativeSelect,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/index.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface RouteMetric {
  route: string
  requests: number
  errors: number
  p50: number
  p95: number
  p99: number
}

interface MetricsWindow {
  timestamp: string
  requestsTotal: number
  requestsPerSecond: number
  latencyP50: number
  latencyP95: number
  latencyP99: number
  errorRate: number
  saturation: number
  routes: RouteMetric[]
}

interface StorageSnapshot {
  timestamp: string
  database: Array<{table: string; bytes?: number; rows?: number}>
  queues: Array<{queue: string; waiting: number; active: number; failed: number; dlq: number}>
  cache: {hits: number; misses: number; keys: number}
  files?: {files: number; bytes: number; quota?: number}
  process: {memoryBytes: number; cpuPercent: number; uptimeSeconds: number; diskFreeBytes?: number}
}

interface ObservabilitySummary {
  generatedAt: string
  performance: MetricsWindow | null
  storage: StorageSnapshot | null
  observabilityEnabled: boolean
}

function formatBytes(value?: number): string {
  if (value === undefined) return "—"
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function ObservabilityView({locale}: {locale: StudioLocale}) {
  const [summary, setSummary] = useState<ObservabilitySummary | null>(null)
  const [metrics, setMetrics] = useState<MetricsWindow[]>([])
  const [storageState, setStorageState] = useState<StorageSnapshot | null>(null)
  const [range, setRange] = useState("15m")
  const [routeFilter, setRouteFilter] = useState("")
  const [selectedRoute, setSelectedRoute] = useState<RouteMetric | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (selectedRange: string) => {
    setError(null)
    try {
      const [summaryData, metricsData, storageData] = await Promise.all([
        apiGet<ObservabilitySummary>("/observability/summary"),
        apiGet<MetricsWindow[]>(`/observability/metrics?range=${encodeURIComponent(selectedRange)}`),
        apiGet<StorageSnapshot>("/observability/storage"),
      ])
      setSummary(summaryData)
      setMetrics(Array.isArray(metricsData) ? metricsData : [])
      setStorageState(storageData)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }, [])

  useEffect(() => {
    void load(range)
  }, [load, range])

  const latest = summary?.performance ?? metrics[metrics.length - 1] ?? null
  const storage = storageState ?? summary?.storage ?? null

  const allRoutes = useMemo(() => {
    const byRoute = new Map<string, RouteMetric>()
    for (const window of metrics) {
      for (const route of window.routes ?? []) {
        const previous = byRoute.get(route.route)
        if (!previous || route.p95 > previous.p95) byRoute.set(route.route, route)
      }
    }
    if (latest?.routes)
      for (const route of latest.routes) if (!byRoute.has(route.route)) byRoute.set(route.route, route)
    return [...byRoute.values()]
  }, [metrics, latest])

  const slowRoutes = useMemo(() => {
    const needle = routeFilter.trim().toLowerCase()
    return [...allRoutes]
      .filter((route) => !needle || route.route.toLowerCase().includes(needle))
      .sort((left, right) => right.p95 - left.p95)
  }, [allRoutes, routeFilter])

  if (summary && !summary.observabilityEnabled) {
    return (
      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
              <Activity className="size-3.5" aria-hidden="true" />
            </span>
            {t(locale, "observability.title")}
          </span>
        }
      >
        <div role="status">
          <EmptyState title={t(locale, "common.none")} description={t(locale, "observability.disabled")} />
        </div>
      </SectionCard>
    )
  }

  const cards = latest
    ? [
        {
          label: t(locale, "observability.throughput"),
          value: `${latest.requestsPerSecond.toFixed(2)} req/s`,
          values: metrics.map((window) => window.requestsPerSecond),
          icon: <Zap className="size-3.5" aria-hidden="true" />,
          accent: true,
        },
        {
          label: t(locale, "observability.latency"),
          value: `p50 ${latest.latencyP50}ms · p95 ${latest.latencyP95}ms · p99 ${latest.latencyP99}ms`,
          values: metrics.map((window) => window.latencyP95),
          icon: <Clock className="size-3.5" aria-hidden="true" />,
          accent: false,
        },
        {
          label: t(locale, "observability.errorRate"),
          value: `${(latest.errorRate * 100).toFixed(2)}%`,
          values: metrics.map((window) => window.errorRate * 100),
          icon: <Sliders className="size-3.5" aria-hidden="true" />,
          accent: false,
        },
        {
          label: t(locale, "observability.saturation"),
          value: `${(latest.saturation * 100).toFixed(1)}%`,
          values: metrics.map((window) => window.saturation * 100),
          icon: <Activity className="size-3.5" aria-hidden="true" />,
          accent: false,
        },
      ]
    : []

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
            <Activity className="size-3.5" aria-hidden="true" />
          </span>
          {t(locale, "observability.title")}
        </h2>
        <div className="flex items-center gap-2">
          <Label htmlFor="observability-range">{t(locale, "observability.range")}</Label>
          <NativeSelect
            id="observability-range"
            aria-label={t(locale, "observability.range")}
            value={range}
            onChange={(event) => setRange(event.target.value)}
            className="h-8 w-24 text-xs"
          >
            <option value="5m">5m</option>
            <option value="15m">15m</option>
          </NativeSelect>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {!latest ? (
        <p className="text-xs text-muted-foreground">{t(locale, "common.loading")}</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map((card) => (
              <SectionCard
                key={card.label}
                title={
                  <span className="flex items-center gap-2 text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                    {card.label}
                  </span>
                }
                actions={
                  <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                    {card.icon}
                  </span>
                }
                contentClassName="space-y-1"
              >
                <p
                  className={`font-semibold leading-tight tracking-tight ${
                    card.accent ? "text-xl text-primary" : "text-base text-foreground"
                  }`}
                >
                  {card.value}
                </p>
                <Sparkline
                  data={card.values.length > 0 ? card.values : [0]}
                  label={card.label}
                  className="mt-3 h-12 w-full"
                />
              </SectionCard>
            ))}
          </div>

          <SectionCard
            title={
              <span className="inline-flex items-center gap-2">
                <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                  <Layers className="size-3.5" aria-hidden="true" />
                </span>
                {t(locale, "observability.routes")}
              </span>
            }
            actions={
              <SearchField
                label={t(locale, "observability.filterRoute")}
                value={routeFilter}
                onValueChange={setRouteFilter}
                placeholder={t(locale, "observability.filterRoute")}
                containerClassName="w-48"
                className="h-8 text-xs"
              />
            }
            contentClassName="space-y-3"
          >
            <FilterToolbar
              label={t(locale, "filters.active")}
              filters={
                routeFilter.trim()
                  ? [{id: "route", label: t(locale, "observability.filterRoute"), value: routeFilter.trim()}]
                  : []
              }
              onRemove={() => setRouteFilter("")}
              onClearAll={() => setRouteFilter("")}
              addFilter={{
                label: t(locale, "filters.add"),
                align: "end",
                fields: [
                  {
                    id: "route",
                    label: t(locale, "observability.filterRoute"),
                    options: allRoutes.map((route) => route.route).sort(),
                  },
                ],
                onAdd: (chip) => setRouteFilter(chip.value ?? ""),
              }}
            />
            {slowRoutes.length === 0 ? (
              <EmptyState title={t(locale, "common.none")} description={t(locale, "observability.routes")} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>route</TableHead>
                    <TableHead>{t(locale, "observability.requests")}</TableHead>
                    <TableHead>{t(locale, "observability.errors")}</TableHead>
                    <TableHead>p50</TableHead>
                    <TableHead>p95</TableHead>
                    <TableHead>p99</TableHead>
                    <TableHead>actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {slowRoutes.map((route) => (
                    <TableRow key={route.route} className="cursor-pointer" onClick={() => setSelectedRoute(route)}>
                      <TableCell className="font-mono text-foreground">{route.route}</TableCell>
                      <TableCell>{route.requests}</TableCell>
                      <TableCell className={route.errors > 0 ? "text-destructive" : undefined}>
                        {route.errors}
                      </TableCell>
                      <TableCell>{route.p50}ms</TableCell>
                      <TableCell>{route.p95}ms</TableCell>
                      <TableCell>{route.p99}ms</TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          onClick={(event) => {
                            event.stopPropagation()
                            setSelectedRoute(route)
                          }}
                        >
                          {t(locale, "common.open")}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </SectionCard>
        </>
      )}

      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
              <Database className="size-3.5" aria-hidden="true" />
            </span>
            {t(locale, "observability.storage")}
          </span>
        }
        actions={
          storage ? (
            <StatusBadge variant="neutral" className="font-mono">
              {storage.timestamp}
            </StatusBadge>
          ) : null
        }
      >
        {!storage ? (
          <EmptyState title={t(locale, "common.none")} description={t(locale, "observability.storage")} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-border bg-secondary/40 p-4 text-xs">
              <h4 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                {t(locale, "observability.database")}
              </h4>
              {storage.database.length === 0 ? (
                <p className="text-muted-foreground">—</p>
              ) : (
                <ul className="space-y-1.5">
                  {storage.database.map((table) => (
                    <li key={table.table} className="flex justify-between gap-2">
                      <span className="font-mono text-foreground">{table.table}</span>
                      <span className="text-muted-foreground">
                        {table.rows ?? 0} {t(locale, "observability.rows")} · {formatBytes(table.bytes)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-lg border border-border bg-secondary/40 p-4 text-xs">
              <h4 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                {t(locale, "observability.queues")}
              </h4>
              {storage.queues.length === 0 ? (
                <p className="text-muted-foreground">—</p>
              ) : (
                <ul className="space-y-1.5">
                  {storage.queues.map((queue) => (
                    <li key={queue.queue} className="flex justify-between gap-2">
                      <span className="font-mono text-foreground">{queue.queue}</span>
                      <span className="text-muted-foreground">
                        {queue.waiting}/{queue.active}/{queue.failed}/{queue.dlq}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-lg border border-border bg-secondary/40 p-4 text-xs">
              <h4 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                {t(locale, "observability.cache")}
              </h4>
              <p className="text-muted-foreground">
                {t(locale, "observability.hits")}: {storage.cache.hits} · {t(locale, "observability.misses")}:{" "}
                {storage.cache.misses} · {t(locale, "observability.keys")}: {storage.cache.keys}
              </p>
              <h4 className="mb-2 mt-4 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                {t(locale, "observability.files")}
              </h4>
              <p className="text-muted-foreground">
                {storage.files
                  ? `${storage.files.files} · ${formatBytes(storage.files.bytes)}${
                      storage.files.quota ? ` / ${formatBytes(storage.files.quota)}` : ""
                    }`
                  : "—"}
              </p>
              {storage.files?.quota ? (
                <ResourceProgress
                  className="mt-2"
                  label={t(locale, "observability.files")}
                  value={storage.files.bytes}
                  max={storage.files.quota}
                  valueLabel={`${Math.round((storage.files.bytes / storage.files.quota) * 100)}%`}
                />
              ) : null}
            </div>
            <div className="rounded-lg border border-border bg-secondary/40 p-4 text-xs">
              <h4 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                {t(locale, "observability.process")}
              </h4>
              <p className="text-muted-foreground">
                {t(locale, "observability.memory")}: {formatBytes(storage.process.memoryBytes)} ·{" "}
                {t(locale, "observability.cpu")}: {storage.process.cpuPercent.toFixed(1)}% ·{" "}
                {t(locale, "observability.uptime")}: {Math.round(storage.process.uptimeSeconds)}s
              </p>
            </div>
          </div>
        )}
      </SectionCard>

      <DetailSheet
        open={selectedRoute !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedRoute(null)
        }}
        title={t(locale, "observability.routeDetail")}
        description={selectedRoute?.route}
      >
        {selectedRoute ? (
          <JsonViewer
            data={selectedRoute}
            rootName="route"
            title={selectedRoute.route}
            defaultExpandDepth={2}
            maxHeight={360}
          />
        ) : null}
      </DetailSheet>
    </section>
  )
}
