import {Bug, Clock, RefreshCw, Search, Terminal} from "lucide-react"
import {useCallback, useEffect, useState} from "react"
import {apiGet, apiPost} from "../../api/client.ts"
import {FilterToolbar} from "../../components/arc/index.ts"
import {DetailSheet} from "../../components/detail-sheet.tsx"
import {
  EmptyState,
  EventTimeline,
  EventTimelineContent,
  EventTimelineItem,
  EventTimelineMarker,
  EventTimelineRail,
  EventTimelineTime,
  EventTimelineTitle,
  JsonViewer,
  type LogEntry,
  type LogLevel,
  LogStream,
  SectionCard,
  StatusBadge,
} from "../../components/overtrue/index.ts"
import {Alert, AlertDescription, Button, Checkbox, Field, Input, Label} from "../../components/ui/index.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface RequestTrace {
  requestId: string
  route: string
  status: number
  durationMs: number
  actorId?: string | null
  tenantId?: string | null
  correlationId?: string | null
  timestamp?: string
  rootCause?: string
  expected?: unknown
  received?: unknown
  actions?: string[]
  replayable?: boolean
  timeline?: Array<{name: string; kind: string; durationMs: number; status?: string; detail?: string}>
}

function statusVariant(status: number): "success" | "info" | "warning" | "error" {
  if (status < 300) return "success"
  if (300 <= status && status < 400) return "info"
  if (status < 500) return "warning"
  return "error"
}

function logLevel(level: unknown): LogLevel {
  const normalized = String(level ?? "info").toLowerCase()
  if (normalized === "debug" || normalized === "warn" || normalized === "error") return normalized
  return "info"
}

function toLogEntries(logs: Array<Record<string, unknown>>): LogEntry[] {
  return logs.map((line, index) => ({
    id: String(line.id ?? index),
    time: (line.time ?? line.timestamp ?? "1970-01-01T00:00:00.000Z") as string | number,
    level: logLevel(line.level),
    source: typeof line.source === "string" ? line.source : undefined,
    message: typeof line.message === "string" ? line.message : JSON.stringify(line),
  }))
}

export function DebugView({locale}: {locale: StudioLocale}) {
  const [requests, setRequests] = useState<RequestTrace[]>([])
  const [logs, setLogs] = useState<Array<Record<string, unknown>>>([])
  const [explained, setExplained] = useState<RequestTrace | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [routeFilter, setRouteFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({limit: "50"})
      if (routeFilter.trim()) params.set("route", routeFilter.trim())
      if (statusFilter.trim()) params.set("status", statusFilter.trim())
      setRequests(await apiGet<RequestTrace[]>(`/debug/requests?${params.toString()}`))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }, [routeFilter, statusFilter])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    let active = true
    apiGet<Array<Record<string, unknown>>>("/debug/logs")
      .then((lines) => {
        if (active) setLogs(Array.isArray(lines) ? lines : [])
      })
      .catch(() => {
        if (active) setLogs([])
      })
    return () => {
      active = false
    }
  }, [])

  async function explain(id: string) {
    setError(null)
    try {
      setExplained(await apiGet<RequestTrace>(`/debug/explain/${encodeURIComponent(id)}`))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function replay(request: RequestTrace) {
    if (request.replayable === false && !confirmed) {
      setError(t(locale, "debug.replayUnsafe"))
      return
    }
    setError(null)
    setMessage(null)
    try {
      await apiPost(`/debug/replay/${encodeURIComponent(request.requestId)}`, {force: confirmed})
      setMessage(t(locale, "debug.replayed"))
      setConfirmed(false)
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  function applyFilters(event: React.FormEvent) {
    event.preventDefault()
    void load()
  }

  const logEntries = toLogEntries(logs)

  return (
    <section className="space-y-4">
      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
              <Bug className="size-3.5" aria-hidden="true" />
            </span>
            {t(locale, "debug.requests")}
          </span>
        }
        actions={<StatusBadge variant="neutral">{requests.length}</StatusBadge>}
        contentClassName="space-y-4"
      >
        <FilterToolbar
          label={t(locale, "debug.title")}
          filters={[
            ...(routeFilter.trim()
              ? [{id: "route", label: t(locale, "debug.routeFilter"), value: routeFilter.trim()}]
              : []),
            ...(statusFilter.trim()
              ? [{id: "status", label: t(locale, "debug.statusFilter"), value: statusFilter.trim()}]
              : []),
          ]}
          onRemove={(id) => {
            if (id === "route") setRouteFilter("")
            if (id === "status") setStatusFilter("")
          }}
          onClearAll={() => {
            setRouteFilter("")
            setStatusFilter("")
          }}
          addFilter={{
            label: t(locale, "filters.add"),
            align: "end",
            fields: [
              {
                id: "route",
                label: t(locale, "debug.routeFilter"),
                options: [...new Set(requests.map((request) => request.route))],
              },
              {
                id: "status",
                label: t(locale, "debug.statusFilter"),
                options: [...new Set(requests.map((request) => String(request.status)))],
              },
            ],
            onAdd: (chip) => {
              if (chip.id === "route") setRouteFilter(chip.value ?? "")
              if (chip.id === "status") setStatusFilter(chip.value ?? "")
            },
          }}
        />
        <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-2">
          <Field className="w-48">
            <Label htmlFor="debug-route">{t(locale, "debug.routeFilter")}</Label>
            <Input
              id="debug-route"
              aria-label={t(locale, "debug.routeFilter")}
              value={routeFilter}
              onChange={(event) => setRouteFilter(event.target.value)}
              className="h-8 text-xs"
            />
          </Field>
          <Field className="w-24">
            <Label htmlFor="debug-status">{t(locale, "debug.statusFilter")}</Label>
            <Input
              id="debug-status"
              aria-label={t(locale, "debug.statusFilter")}
              inputMode="numeric"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="h-8 text-xs"
            />
          </Field>
          <Button type="submit" size="sm">
            <Search className="size-3.5" />
            {t(locale, "debug.applyFilters")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setRouteFilter("")
              setStatusFilter("")
            }}
          >
            <RefreshCw className="size-3.5" />
            {t(locale, "debug.resetFilters")}
          </Button>
        </form>

        <div className="flex items-center gap-2">
          <Checkbox
            id="debug-confirm-replay"
            checked={confirmed}
            onCheckedChange={(checked) => setConfirmed(checked === true)}
          />
          <Label
            htmlFor="debug-confirm-replay"
            className="cursor-pointer normal-case tracking-normal text-xs text-muted-foreground"
          >
            {t(locale, "debug.confirmReplay")}
          </Label>
        </div>

        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {message ? <p className="text-xs text-success">{message}</p> : null}

        {requests.length === 0 ? (
          <EmptyState title={t(locale, "common.none")} description={t(locale, "debug.requests")} />
        ) : (
          <ul className="space-y-2">
            {requests.map((request) => (
              <li
                key={request.requestId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/30 px-3 py-2.5"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <StatusBadge variant="neutral" className="font-mono">
                    {request.requestId}
                  </StatusBadge>
                  <span className="truncate text-xs font-medium text-foreground">{request.route}</span>
                  <StatusBadge variant={statusVariant(request.status)}>{request.status}</StatusBadge>
                  <span className="text-[11px] text-muted-foreground">{request.durationMs}ms</span>
                  {request.replayable === false ? (
                    <StatusBadge variant="warning">{t(locale, "debug.nonIdempotent")}</StatusBadge>
                  ) : null}
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="link" size="sm" onClick={() => void explain(request.requestId)}>
                    {t(locale, "debug.explain")}
                  </Button>
                  <Button variant="link" size="sm" onClick={() => void replay(request)}>
                    {t(locale, "debug.replay")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <DetailSheet
        open={explained !== null}
        onOpenChange={(open) => {
          if (!open) setExplained(null)
        }}
        title={t(locale, "debug.rootCause")}
        description={explained ? `${explained.route} · ${explained.requestId}` : undefined}
        bodyClassName="space-y-4"
      >
        {explained ? (
          <>
            <p className="text-sm text-foreground">{explained.rootCause ?? "—"}</p>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2">
                <h3 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                  {t(locale, "debug.expected")}
                </h3>
                <JsonViewer
                  data={explained.expected ?? null}
                  rootName="expected"
                  title={t(locale, "debug.expected")}
                  defaultExpandDepth={2}
                  maxHeight={220}
                />
              </div>
              <div className="space-y-2">
                <h3 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                  {t(locale, "debug.received")}
                </h3>
                <JsonViewer
                  data={explained.received ?? null}
                  rootName="received"
                  title={t(locale, "debug.received")}
                  defaultExpandDepth={2}
                  maxHeight={220}
                />
              </div>
            </div>
            {explained.actions && explained.actions.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                  {t(locale, "debug.nextActions")}
                </h3>
                <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                  {explained.actions.map((action) => (
                    <li key={action}>{action}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="space-y-2">
              <h3 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                {t(locale, "debug.timeline")}
              </h3>
              <EventTimeline aria-label={t(locale, "debug.timeline")} className="text-xs">
                {(explained.timeline ?? []).map((step) => (
                  <EventTimelineItem
                    key={`${step.kind}:${step.name}:${step.durationMs}:${step.status ?? ""}:${step.detail ?? ""}`}
                  >
                    <EventTimelineRail>
                      <EventTimelineMarker>
                        <Clock aria-hidden="true" />
                      </EventTimelineMarker>
                    </EventTimelineRail>
                    <EventTimelineContent>
                      <EventTimelineTitle className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {step.name} ({step.kind})
                        </span>
                        <EventTimelineTime className="text-[11px] text-muted-foreground">
                          {step.durationMs}ms {step.status ? `[${step.status}]` : ""}
                          {step.detail ? ` — ${step.detail}` : ""}
                        </EventTimelineTime>
                      </EventTimelineTitle>
                    </EventTimelineContent>
                  </EventTimelineItem>
                ))}
              </EventTimeline>
            </div>
          </>
        ) : null}
      </DetailSheet>

      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
              <Terminal className="size-3.5" aria-hidden="true" />
            </span>
            {t(locale, "debug.logs")}
          </span>
        }
      >
        {logs.length === 0 ? (
          <EmptyState title={t(locale, "common.none")} description={t(locale, "debug.logsEmpty")} />
        ) : (
          <LogStream entries={logEntries} title={t(locale, "debug.logs")} live={false} height={260} />
        )}
      </SectionCard>
    </section>
  )
}
