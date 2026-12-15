import {Bot, RefreshCw, Sliders} from "lucide-react"
import {useCallback, useEffect, useState} from "react"
import {apiGet, apiPost} from "../../api/client.ts"
import {
  EmptyState,
  JsonViewer,
  type RunStep,
  RunSteps,
  SectionCard,
  StatusBadge,
} from "../../components/overtrue/index.ts"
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
  Checkbox,
  Label,
} from "../../components/ui/index.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface AgentRun {
  id: string
  agentId: string
  status: string
  cost?: number
  input?: unknown
  output?: unknown
  tools?: Array<Record<string, unknown>>
  timeline?: Array<{name: string; kind: string; durationMs: number; status?: string}>
  approvals?: Array<Record<string, unknown>>
  startedAt?: string
  finishedAt?: string
}

function runVariant(status: string): "success" | "error" | "warning" | "info" {
  if (status === "completed" || status === "succeeded") return "success"
  if (status === "failed" || status === "rejected") return "error"
  if (status === "awaiting-approval") return "warning"
  return "info"
}

function stepStatus(status?: string): RunStep["status"] {
  const normalized = (status ?? "").toLowerCase()
  if (normalized === "completed" || normalized === "succeeded" || normalized === "ok" || normalized === "done") {
    return "done"
  }
  if (normalized === "failed" || normalized === "error" || normalized === "rejected") return "error"
  if (normalized === "running" || normalized === "active") return "running"
  return "pending"
}

export function AgentsView({locale}: {locale: StudioLocale}) {
  const [runs, setRuns] = useState<AgentRun[]>([])
  const [detail, setDetail] = useState<AgentRun | null>(null)
  const [pendingReplay, setPendingReplay] = useState<AgentRun | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const page = await apiGet<{items: AgentRun[]}>("/agents/runs")
      setRuns(page.items)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function openRun(id: string) {
    setError(null)
    try {
      setDetail(await apiGet<AgentRun>(`/agents/runs/${encodeURIComponent(id)}`))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function decide(run: AgentRun, approved: boolean) {
    setError(null)
    try {
      await apiPost(`/agents/runs/${encodeURIComponent(run.id)}/approve`, {approved})
      await load()
      if (detail?.id === run.id) await openRun(run.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function replay(run: AgentRun, force: boolean) {
    setError(null)
    setMessage(null)
    try {
      await apiPost(`/agents/runs/${encodeURIComponent(run.id)}/replay`, {force})
      setPendingReplay(null)
      setConfirmed(false)
      setMessage(t(locale, "agents.replayed"))
      await load()
      if (detail?.id === run.id) await openRun(run.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  return (
    <section className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
      <div className="space-y-4">
        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                <Bot className="size-3.5" aria-hidden="true" />
              </span>
              {t(locale, "agents.runs")}
            </span>
          }
          actions={<StatusBadge variant="neutral">{runs.length}</StatusBadge>}
        >
          {runs.length === 0 ? (
            <EmptyState title={t(locale, "common.none")} description={t(locale, "agents.runs")} />
          ) : (
            <ul className="space-y-2">
              {runs.map((run) => (
                <li
                  key={run.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/30 px-3 py-2.5"
                >
                  <span className="flex min-w-0 flex-wrap items-center gap-2">
                    <StatusBadge variant="neutral" className="font-mono">
                      {run.id}
                    </StatusBadge>
                    <span className="truncate text-xs font-medium text-foreground">{run.agentId}</span>
                    <StatusBadge variant={runVariant(run.status)}>{run.status}</StatusBadge>
                    {run.cost !== undefined ? (
                      <span className="text-[11px] text-muted-foreground">${run.cost}</span>
                    ) : null}
                  </span>
                  <span className="flex flex-wrap items-center gap-1">
                    <Button variant="link" size="sm" onClick={() => void openRun(run.id)}>
                      {t(locale, "common.open")}
                    </Button>
                    <Button
                      variant="link"
                      size="sm"
                      onClick={() => {
                        setConfirmed(false)
                        setPendingReplay(run)
                      }}
                    >
                      {t(locale, "debug.replay")}
                    </Button>
                    {run.status === "awaiting-approval" ? (
                      <>
                        <Button variant="link" size="sm" onClick={() => void decide(run, true)}>
                          {t(locale, "agents.approve")}
                        </Button>
                        <Button
                          variant="link"
                          size="sm"
                          className="text-destructive"
                          onClick={() => void decide(run, false)}
                        >
                          {t(locale, "agents.reject")}
                        </Button>
                      </>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {message ? <p className="mt-3 text-xs text-success">{message}</p> : null}
          {error ? (
            <Alert variant="destructive" className="mt-3">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </SectionCard>
      </div>

      <SectionCard
        className="h-fit"
        title={
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
              <Sliders className="size-3.5" aria-hidden="true" />
            </span>
            {t(locale, "agents.trace")}
            {detail ? <span className="font-mono text-xs font-normal text-muted-foreground">{detail.id}</span> : null}
          </span>
        }
        contentClassName="space-y-4"
      >
        {detail ? (
          <>
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge variant="neutral">{detail.agentId}</StatusBadge>
              <StatusBadge variant={runVariant(detail.status)}>{detail.status}</StatusBadge>
              <StatusBadge variant="neutral">{detail.cost !== undefined ? `$${detail.cost}` : "—"}</StatusBadge>
            </div>
            {detail.timeline && detail.timeline.length > 0 ? (
              <RunSteps
                title={t(locale, "debug.timeline")}
                steps={detail.timeline.map((step, index) => ({
                  id: `${step.kind}:${step.name}:${step.durationMs}:${step.status ?? ""}:${index}`,
                  title: `${step.name} (${step.kind})`,
                  status: stepStatus(step.status),
                  meta: `${step.durationMs}ms ${step.status ? `[${step.status}]` : ""}`,
                }))}
              />
            ) : null}
            {detail.tools && detail.tools.length > 0 ? (
              <div className="space-y-2">
                <h4 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                  {t(locale, "agents.tools")}
                </h4>
                <JsonViewer
                  data={detail.tools}
                  rootName="tools"
                  title={t(locale, "agents.tools")}
                  defaultExpandDepth={2}
                  maxHeight={220}
                />
              </div>
            ) : null}
            {detail.approvals && detail.approvals.length > 0 ? (
              <div className="space-y-2">
                <h4 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                  {t(locale, "agents.approvals")}
                </h4>
                <JsonViewer
                  data={detail.approvals}
                  rootName="approvals"
                  title={t(locale, "agents.approvals")}
                  defaultExpandDepth={2}
                  maxHeight={180}
                />
              </div>
            ) : null}
            <div className="space-y-2">
              <h4 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                {t(locale, "playground.output")}
              </h4>
              <JsonViewer
                data={detail.output ?? null}
                rootName="output"
                title={t(locale, "playground.output")}
                defaultExpandDepth={2}
                maxHeight={240}
              />
            </div>
          </>
        ) : (
          <EmptyState title={t(locale, "common.none")} description={t(locale, "agents.trace")} />
        )}
      </SectionCard>

      <AlertDialog
        open={pendingReplay !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingReplay(null)
            setConfirmed(false)
          }
        }}
      >
        <AlertDialogContent aria-label={t(locale, "agents.confirmReplay")}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t(locale, "agents.confirmReplay")}</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-mono">{pendingReplay?.id}</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex items-center gap-2">
            <Checkbox
              id="agents-confirm-replay"
              checked={confirmed}
              onCheckedChange={(checked) => setConfirmed(checked === true)}
            />
            <Label
              htmlFor="agents-confirm-replay"
              className="cursor-pointer normal-case tracking-normal text-xs text-muted-foreground"
            >
              {t(locale, "common.confirm")}
            </Label>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>{t(locale, "common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingReplay) void replay(pendingReplay, confirmed)
              }}
            >
              <RefreshCw className="size-3.5" />
              {t(locale, "debug.replay")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
