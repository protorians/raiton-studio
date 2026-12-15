import {CheckCircle2, Clock, RefreshCw, ShieldCheck, Stethoscope, TriangleAlert} from "lucide-react"
import {useCallback, useEffect, useState} from "react"
import {apiGet} from "../../api/client.ts"
import {EmptyState, MetricGroup, MetricGroupItem, SectionCard, StatusBadge} from "../../components/overtrue/index.ts"
import {Alert, AlertDescription, Button} from "../../components/ui/index.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface DiagnosticCheck {
  name: string
  status: string
  message: string
  remediation?: string
}

interface CompatibilityReport {
  compatible: boolean
  studioVersion: string
  contractVersion: string
  expectedMajor: number
  actualMajor: number
  message: string
  migrationGuide: string
}

interface DiagnosticReport {
  status: "healthy" | "degraded" | "unhealthy"
  healthy: boolean
  checks: DiagnosticCheck[]
  activeCapabilities: string[]
  adapterVersion: string | null
  pendingMigrations: Array<{id: string; name: string}>
  compatibility: CompatibilityReport
  generatedAt: string
}

function checkTone(status: string): "success" | "warning" | "error" {
  const normalized = status.toLowerCase()
  if (normalized === "healthy" || normalized === "pass" || normalized === "ok") return "success"
  if (normalized === "degraded" || normalized === "warn" || normalized === "warning") return "warning"
  return "error"
}

export function DoctorView({locale}: {locale: StudioLocale}) {
  const [report, setReport] = useState<DiagnosticReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setReport(await apiGet<DiagnosticReport>("/diagnostics"))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
            <Stethoscope className="size-3.5" aria-hidden="true" />
          </span>
          {t(locale, "diagnostics.title")}
        </h2>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className="size-3.5" aria-hidden="true" />
          {t(locale, "common.refresh")}
        </Button>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {!report ? (
        <p className="text-xs text-muted-foreground">{loading ? t(locale, "common.loading") : "—"}</p>
      ) : (
        <>
          <MetricGroup aria-label={t(locale, "diagnostics.title")}>
            <MetricGroupItem
              label={t(locale, "diagnostics.status")}
              value={
                <span className="inline-flex flex-wrap items-center gap-2">
                  <StatusBadge variant={checkTone(report.status)}>{report.status}</StatusBadge>
                </span>
              }
              context={report.healthy ? t(locale, "diagnostics.healthy") : t(locale, "diagnostics.unhealthy")}
            />
            <MetricGroupItem
              label={t(locale, "diagnostics.adapter")}
              value={<span className="font-mono text-xs text-foreground">{report.adapterVersion ?? "—"}</span>}
            />
            <MetricGroupItem
              label={t(locale, "diagnostics.capabilities")}
              value={
                <span className="flex flex-wrap gap-1.5">
                  {report.activeCapabilities.length > 0 ? (
                    report.activeCapabilities.map((capability) => (
                      <StatusBadge key={capability} variant="info">
                        {capability}
                      </StatusBadge>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </span>
              }
            />
            <MetricGroupItem
              label={t(locale, "diagnostics.generatedAt")}
              value={
                <span className="flex items-center gap-1.5 font-mono text-[11px] text-foreground">
                  <Clock className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  {report.generatedAt}
                </span>
              }
            />
          </MetricGroup>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard
              title={
                <span className="inline-flex items-center gap-2">
                  <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                  </span>
                  {t(locale, "diagnostics.compatibility")}
                </span>
              }
              actions={
                <StatusBadge variant={report.compatibility.compatible ? "success" : "error"}>
                  {report.compatibility.compatible ? "compatible" : "incompatible"}
                </StatusBadge>
              }
              contentClassName="space-y-2 text-xs"
            >
              <p className="text-foreground">{report.compatibility.message}</p>
              <p className="text-muted-foreground">
                {report.compatibility.studioVersion} · {report.compatibility.contractVersion}
              </p>
              {!report.compatibility.compatible ? (
                <a
                  className="inline-flex text-primary-soft underline underline-offset-4 hover:text-primary"
                  href={report.compatibility.migrationGuide}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t(locale, "docs.link")}
                </a>
              ) : null}
            </SectionCard>

            <SectionCard
              title={
                <span className="inline-flex items-center gap-2">
                  <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                    <TriangleAlert className="size-3.5" aria-hidden="true" />
                  </span>
                  {t(locale, "diagnostics.migrations")}
                </span>
              }
              actions={
                <StatusBadge variant={report.pendingMigrations.length > 0 ? "warning" : "success"}>
                  {report.pendingMigrations.length}
                </StatusBadge>
              }
            >
              {report.pendingMigrations.length === 0 ? (
                <EmptyState title={t(locale, "common.none")} description={t(locale, "diagnostics.noneMigrations")} />
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {report.pendingMigrations.map((migration) => (
                    <li key={migration.id} className="flex items-center gap-2">
                      <StatusBadge variant="neutral" className="font-mono">
                        {migration.id}
                      </StatusBadge>
                      <span className="text-foreground">{migration.name}</span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>

          <SectionCard
            title={
              <span className="inline-flex items-center gap-2">
                <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                </span>
                {t(locale, "diagnostics.checks")}
              </span>
            }
            actions={<StatusBadge variant="neutral">{report.checks.length}</StatusBadge>}
          >
            <ul className="space-y-1.5">
              {report.checks.map((check) => (
                <li
                  key={check.name}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-secondary/30 px-3 py-2.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[12px] text-foreground">{check.name}</span>
                      <StatusBadge variant={checkTone(check.status)}>{check.status}</StatusBadge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">{check.message}</p>
                    {check.remediation ? (
                      <p className="text-[11px] text-warning">
                        {t(locale, "diagnostics.remediation")}: {check.remediation}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </SectionCard>
        </>
      )}
    </section>
  )
}
