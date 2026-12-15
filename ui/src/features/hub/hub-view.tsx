import {ArrowUpRight, Boxes, RefreshCw} from "lucide-react"
import {useCallback, useEffect, useState} from "react"
import {apiGet} from "../../api/client.ts"
import {
  DetailList,
  EmptyState,
  MetricGroup,
  MetricGroupItem,
  SectionCard,
  StatusBadge,
} from "../../components/overtrue/index.ts"
import {Alert, AlertDescription, Button} from "../../components/ui/index.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface ProjectEntry {
  id: string
  name: string
  url: string
  environment: string
  health: string
  reachable: boolean
  version?: string | null
  raitonVersion?: string | null
  capabilities?: string[]
  tags?: string[]
  errorCode?: string | null
  checkedAt?: string
  cached?: boolean
}

interface InstanceSummary {
  project?: string
  environment?: string
  studioVersion?: string
  raitonVersion?: string
  capabilities?: string[]
  health?: string
  lastSeen?: string
}

export function HubView({locale}: {locale: StudioLocale}) {
  const [projects, setProjects] = useState<ProjectEntry[]>([])
  const [summary, setSummary] = useState<InstanceSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (force = false) => {
    setLoading(true)
    setError(null)
    try {
      const [projectsData, summaryData] = await Promise.all([
        apiGet<{projects: ProjectEntry[]}>(`/hub/projects${force ? "?force=true" : ""}`),
        apiGet<InstanceSummary>("/hub/summary"),
      ])
      setProjects(projectsData.projects)
      setSummary(summaryData)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const healthVariant = (health: string): "success" | "warning" | "error" =>
    health === "ok" || health === "healthy" ? "success" : health === "degraded" ? "warning" : "error"

  return (
    <section className="space-y-4">
      {summary ? (
        <MetricGroup aria-label={t(locale, "hub.summary")}>
          <MetricGroupItem
            label={t(locale, "hub.project")}
            value={<span className="text-sm font-medium text-foreground">{summary.project ?? "—"}</span>}
          />
          <MetricGroupItem
            label={t(locale, "hub.environment")}
            value={<span className="text-sm font-medium text-foreground">{summary.environment ?? "—"}</span>}
          />
          <MetricGroupItem
            label={t(locale, "hub.version")}
            value={
              <span className="font-mono text-xs text-foreground">
                {summary.studioVersion ?? "—"} / {summary.raitonVersion ?? "—"}
              </span>
            }
          />
          <MetricGroupItem
            label={t(locale, "hub.health")}
            value={
              <StatusBadge variant={healthVariant(summary.health ?? "down")}>{summary.health ?? "down"}</StatusBadge>
            }
          />
        </MetricGroup>
      ) : null}

      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
              <Boxes className="size-3.5" aria-hidden="true" />
            </span>
            {t(locale, "hub.summary")}
          </span>
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => void load(true)} disabled={loading}>
            <RefreshCw className="size-3.5" />
            {t(locale, "hub.refresh")}
          </Button>
        }
        contentClassName="space-y-3"
      >
        {summary?.capabilities?.length ? (
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
              {t(locale, "hub.capabilities")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {summary.capabilities.map((capability) => (
                <StatusBadge key={capability} variant="info">
                  {capability}
                </StatusBadge>
              ))}
            </div>
          </div>
        ) : null}

        <div className="space-y-2.5">
          <h2 className="text-sm font-semibold text-foreground">{t(locale, "hub.projects")}</h2>
          {projects.length === 0 ? (
            <EmptyState title={t(locale, "common.none")} description={t(locale, "hub.noProjects")} />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {projects.map((project) => (
                <li key={project.id}>
                  <SectionCard
                    className="h-full"
                    title={project.name}
                    description={`${project.environment} · ${project.url}`}
                    actions={
                      <StatusBadge variant={project.reachable ? "success" : "error"}>{project.health}</StatusBadge>
                    }
                    contentClassName="space-y-3"
                  >
                    <DetailList
                      divided
                      items={[
                        {
                          id: "version",
                          label: t(locale, "hub.version"),
                          value: <span className="font-mono">{project.version ?? "—"}</span>,
                        },
                        {
                          id: "raiton",
                          label: "Raiton",
                          value: <span className="font-mono">{project.raitonVersion ?? "—"}</span>,
                        },
                      ]}
                    />
                    {project.capabilities && project.capabilities.length > 0 ? (
                      <p className="flex flex-wrap gap-1.5">
                        {project.capabilities.map((capability) => (
                          <StatusBadge key={capability} variant="neutral">
                            {capability}
                          </StatusBadge>
                        ))}
                      </p>
                    ) : null}
                    {project.tags && project.tags.length > 0 ? (
                      <p className="text-[11px] text-muted-foreground">
                        {t(locale, "hub.tags")}: {project.tags.join(", ")}
                      </p>
                    ) : null}
                    {!project.reachable && project.errorCode ? (
                      <p className="text-xs text-destructive">{project.errorCode}</p>
                    ) : null}
                    <a
                      className="inline-flex items-center gap-1.5 text-xs text-primary-soft underline underline-offset-4 hover:text-primary"
                      href={project.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t(locale, "hub.deepLink")}
                      <ArrowUpRight className="size-3" />
                    </a>
                  </SectionCard>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SectionCard>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </section>
  )
}
