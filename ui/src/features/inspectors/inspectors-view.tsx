import {Activity, Check, Clock, Layers, RefreshCw} from "lucide-react"
import {useEffect, useState} from "react"
import {apiGet, apiPost} from "../../api/client.ts"
import {FilterToolbar} from "../../components/arc/index.ts"
import {DetailSheet} from "../../components/detail-sheet.tsx"
import {DetailList, EmptyState, JsonViewer, SectionCard, StatusBadge} from "../../components/overtrue/index.ts"
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
} from "../../components/ui/index.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface Queue {
  name: string
  waiting: number
  active: number
  completed: number
  failed: number
  dlq: number
}

interface Job {
  id: string
  queue: string
  name: string
  status: string
  attempts: number
  maxAttempts?: number
  payload?: unknown
  error?: string
  idempotencyKey?: string
}

interface EventRecord {
  id: string
  name: string
  payload?: unknown
  consumers?: string[]
  outboxStatus?: string
  createdAt?: string
}

function jobVariant(status: string): "success" | "error" | "info" | "warning" {
  if (status === "completed") return "success"
  if (status === "failed" || status === "dead-lettered") return "error"
  if (status === "active") return "info"
  return "warning"
}

export function InspectorsView({locale}: {locale: StudioLocale}) {
  const [queues, setQueues] = useState<Queue[]>([])
  const [selectedQueue, setSelectedQueue] = useState<string | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [jobDetail, setJobDetail] = useState<Job | null>(null)
  const [eventDetail, setEventDetail] = useState<EventRecord | null>(null)
  const [events, setEvents] = useState<EventRecord[]>([])
  const [outbox, setOutbox] = useState<EventRecord[]>([])
  const [statusFilter, setStatusFilter] = useState("")
  const [pendingReplay, setPendingReplay] = useState<Job | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      apiGet<Queue[]>("/inspectors/queues"),
      apiGet<EventRecord[]>("/inspectors/events"),
      apiGet<EventRecord[]>("/inspectors/outbox"),
    ])
      .then(([queueList, eventList, outboxList]) => {
        setQueues(queueList)
        setEvents(eventList)
        setOutbox(outboxList)
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)))
  }, [])

  async function openQueue(name: string, status = statusFilter) {
    setSelectedQueue(name)
    setJobDetail(null)
    try {
      const params = new URLSearchParams({limit: "50"})
      if (status) params.set("status", status)
      const page = await apiGet<{items: Job[]}>(`/inspectors/queues/${encodeURIComponent(name)}/jobs?${params}`)
      setJobs(page.items)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function openJob(id: string) {
    try {
      setJobDetail(await apiGet<Job>(`/inspectors/jobs/${encodeURIComponent(id)}`))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function executeReplay(job: Job, force: boolean) {
    setError(null)
    setMessage(null)
    try {
      await apiPost(`/inspectors/jobs/${encodeURIComponent(job.id)}/replay`, {force})
      setMessage(t(locale, "inspectors.replaying"))
      setPendingReplay(null)
      if (selectedQueue) await openQueue(selectedQueue)
      if (jobDetail?.id === job.id) setJobDetail(await apiGet<Job>(`/inspectors/jobs/${encodeURIComponent(job.id)}`))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  function requestReplay(job: Job) {
    const safeStatus = job.status === "failed" || job.status === "dead-lettered" || job.status === "waiting"
    if (safeStatus) {
      void executeReplay(job, false)
    } else {
      setPendingReplay(job)
    }
  }

  return (
    <section className="space-y-4">
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {message ? <p className="text-xs text-success">{message}</p> : null}

      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
              <Layers className="size-3.5" aria-hidden="true" />
            </span>
            {t(locale, "inspectors.queues")}
          </span>
        }
        actions={<StatusBadge variant="neutral">{queues.length}</StatusBadge>}
      >
        {queues.length === 0 ? (
          <EmptyState title={t(locale, "common.none")} description={t(locale, "inspectors.queues")} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {queues.map((queue) => (
              <button
                key={queue.name}
                type="button"
                onClick={() => void openQueue(queue.name)}
                aria-pressed={selectedQueue === queue.name}
                className={`rounded-lg border p-4 text-left transition-colors ${
                  selectedQueue === queue.name
                    ? "border-primary bg-primary/8"
                    : "border-border bg-card hover:border-border-strong hover:bg-accent"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{queue.name}</span>
                  <Activity className="size-3.5 text-primary-soft" aria-hidden="true" />
                </span>
                <span className="mt-2.5 flex flex-wrap gap-1.5">
                  <StatusBadge variant="warning">{queue.waiting}</StatusBadge>
                  <StatusBadge variant="info">{queue.active}</StatusBadge>
                  <StatusBadge variant="error">{queue.failed}</StatusBadge>
                  <StatusBadge variant="neutral">
                    {t(locale, "inspectors.dlq")} {queue.dlq}
                  </StatusBadge>
                </span>
                <span className="sr-only">
                  {queue.waiting}/{queue.active}/{queue.failed}/{queue.dlq}
                </span>
              </button>
            ))}
          </div>
        )}
      </SectionCard>

      {selectedQueue ? (
        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                <Clock className="size-3.5" aria-hidden="true" />
              </span>
              {t(locale, "inspectors.jobs")} — <span className="font-mono text-xs">{selectedQueue}</span>
            </span>
          }
        >
          <div className="mb-3">
            <FilterToolbar
              label={t(locale, "inspectors.statusFilter")}
              filters={
                statusFilter
                  ? [
                      {
                        id: "status",
                        label: t(locale, "inspectors.statusFilter"),
                        value: statusFilter,
                      },
                    ]
                  : []
              }
              onRemove={() => {
                setStatusFilter("")
                if (selectedQueue) void openQueue(selectedQueue, "")
              }}
              onClearAll={() => {
                setStatusFilter("")
                if (selectedQueue) void openQueue(selectedQueue, "")
              }}
              addFilter={{
                label: t(locale, "inspectors.statusFilter"),
                align: "end",
                fields: [
                  {
                    id: "status",
                    label: t(locale, "inspectors.statusFilter"),
                    options: ["waiting", "active", "completed", "failed", "dead-lettered"],
                  },
                ],
                onAdd: (chip) => {
                  const next = chip.value ?? ""
                  setStatusFilter(next)
                  if (selectedQueue) void openQueue(selectedQueue, next)
                },
              }}
            />
          </div>
          {jobs.length === 0 ? (
            <EmptyState title={t(locale, "common.none")} description={t(locale, "inspectors.jobs")} />
          ) : (
            <ul className="space-y-2">
              {jobs.map((job) => (
                <li
                  key={job.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/30 px-3 py-2.5"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <StatusBadge variant="neutral" className="font-mono">
                      {job.id}
                    </StatusBadge>
                    <span className="truncate text-xs font-medium text-foreground">{job.name}</span>
                    <StatusBadge variant={jobVariant(job.status)}>{job.status}</StatusBadge>
                    <span className="text-[11px] text-muted-foreground">({job.attempts})</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="link" size="sm" onClick={() => void openJob(job.id)}>
                      {t(locale, "common.open")}
                    </Button>
                    <Button variant="link" size="sm" onClick={() => requestReplay(job)}>
                      {t(locale, "inspectors.replay")}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      ) : null}

      <DetailSheet
        open={jobDetail !== null}
        onOpenChange={(open) => {
          if (!open) setJobDetail(null)
        }}
        title={t(locale, "inspectors.jobDetail")}
        description={jobDetail ? `${jobDetail.name} · ${jobDetail.id}` : undefined}
      >
        {jobDetail ? (
          <div className="space-y-3">
            <DetailList
              divided
              items={[
                {
                  id: "attempts",
                  label: t(locale, "inspectors.attempts"),
                  value: `${jobDetail.attempts}/${jobDetail.maxAttempts ?? "?"}`,
                },
                {
                  id: "dlq",
                  label: t(locale, "inspectors.dlq"),
                  value: jobDetail.status === "dead-lettered" ? "yes" : "no",
                },
                {
                  id: "error",
                  label: t(locale, "common.error"),
                  value: <span className="text-destructive">{jobDetail.error ?? "—"}</span>,
                },
                {
                  id: "idempotency",
                  label: "idempotency",
                  value: <span className="font-mono">{jobDetail.idempotencyKey ?? "—"}</span>,
                },
              ]}
            />
            <div className="space-y-2">
              <h4 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                {t(locale, "inspectors.payload")}
              </h4>
              <JsonViewer
                data={jobDetail.payload ?? null}
                rootName="payload"
                title={t(locale, "inspectors.payload")}
                defaultExpandDepth={2}
                maxHeight={240}
                copyable={false}
              />
            </div>
          </div>
        ) : null}
      </DetailSheet>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                <Activity className="size-3.5" aria-hidden="true" />
              </span>
              {t(locale, "inspectors.events")}
            </span>
          }
          actions={<StatusBadge variant="neutral">{events.length}</StatusBadge>}
        >
          {events.length === 0 ? (
            <EmptyState title={t(locale, "common.none")} description={t(locale, "inspectors.events")} />
          ) : (
            <ul className="space-y-2.5">
              {events.map((event) => (
                <li
                  key={event.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/40 px-3.5 py-3 text-xs"
                >
                  <div className="min-w-0 space-y-1.5">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                      {event.name} <span className="font-mono text-muted-foreground">{event.id}</span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {t(locale, "inspectors.consumers")}: {(event.consumers ?? []).join(", ") || "—"} ·{" "}
                      {t(locale, "inspectors.outboxStatus")}: {event.outboxStatus ?? "—"}
                    </p>
                  </div>
                  <Button variant="link" size="sm" onClick={() => setEventDetail(event)}>
                    {t(locale, "common.open")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                <RefreshCw className="size-3.5" aria-hidden="true" />
              </span>
              {t(locale, "inspectors.outbox")}
            </span>
          }
          actions={<StatusBadge variant="neutral">{outbox.length}</StatusBadge>}
        >
          {outbox.length === 0 ? (
            <EmptyState title={t(locale, "common.none")} description={t(locale, "inspectors.outboxEmpty")} />
          ) : (
            <ul className="space-y-1.5 text-xs">
              {outbox.map((event) => (
                <li
                  key={event.id}
                  className="flex items-center justify-between gap-2 border-b border-border py-2.5 last:border-0"
                >
                  <span className="text-foreground">{event.name}</span>
                  <span className="text-[11px] text-muted-foreground">{event.outboxStatus ?? "—"}</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <DetailSheet
        open={eventDetail !== null}
        onOpenChange={(open) => {
          if (!open) setEventDetail(null)
        }}
        title={eventDetail ? eventDetail.name : t(locale, "inspectors.events")}
        description={eventDetail?.id}
      >
        {eventDetail ? (
          <div className="space-y-3">
            <DetailList
              divided
              items={[
                {
                  id: "consumers",
                  label: t(locale, "inspectors.consumers"),
                  value: (eventDetail.consumers ?? []).join(", ") || "—",
                },
                {
                  id: "outboxStatus",
                  label: t(locale, "inspectors.outboxStatus"),
                  value: eventDetail.outboxStatus ?? "—",
                },
              ]}
            />
            <div className="space-y-2">
              <h4 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                {t(locale, "inspectors.payload")}
              </h4>
              <JsonViewer
                data={eventDetail.payload ?? null}
                rootName="payload"
                title={eventDetail.name}
                defaultExpandDepth={2}
                maxHeight={360}
                copyable={false}
              />
            </div>
          </div>
        ) : null}
      </DetailSheet>

      <AlertDialog
        open={pendingReplay !== null}
        onOpenChange={(open) => {
          if (!open) setPendingReplay(null)
        }}
      >
        <AlertDialogContent aria-label={t(locale, "inspectors.confirmReplay")}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t(locale, "inspectors.confirmReplay")}</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-mono">{pendingReplay?.id}</span> ({pendingReplay?.status})
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t(locale, "common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingReplay) void executeReplay(pendingReplay, true)
              }}
            >
              <Check className="size-3.5" />
              {t(locale, "common.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
