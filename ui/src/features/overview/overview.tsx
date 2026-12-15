import {Activity, CheckCircle2, Layers, ShieldCheck, Sparkles} from "lucide-react"
import {
  EmptyState,
  MetricGroup,
  MetricGroupItem,
  SectionCard,
  Sparkline,
  StatusBadge,
} from "../../components/overtrue/index.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

export interface HealthLike {
  status?: "healthy" | "degraded" | "unhealthy"
  capabilities?: string[]
  version?: string
  basePath?: string
  auth?: {mode?: "bearer" | "loopback"}
  checks?: Array<{name: string; status: string; message: string}>
}

export interface OverviewProps {
  locale: StudioLocale
  health: HealthLike | null
  unavailable?: boolean
}

function checkTone(status: string): "success" | "warning" | "error" {
  const normalized = status.toLowerCase()
  if (normalized === "ok" || normalized === "healthy" || normalized === "pass" || normalized === "up") return "success"
  if (normalized === "degraded" || normalized === "warn" || normalized === "warning") return "warning"
  return "error"
}

function pulseSeries(ratio: number): number[] {
  const clamped = Math.max(0.04, Math.min(1, ratio))
  const source = [118, 106, 112, 78, 88, 52, 64, 30, 42, 18]
  return source.map((value) => Math.round(140 - (140 - value) * (0.45 + clamped * 0.55)))
}

export function Overview({locale, health, unavailable}: OverviewProps) {
  const capabilities = health?.capabilities ?? []
  const checks = health?.checks ?? []
  const passedChecks = checks.filter((check) => checkTone(check.status) === "success").length
  const ratio = checks.length > 0 ? passedChecks / checks.length : health?.status === "healthy" ? 1 : 0
  const statusLabel = unavailable
    ? t(locale, "status.unavailable")
    : health?.status
      ? t(locale, `status.${health.status}`)
      : t(locale, "status.checking")

  const stats = [
    {
      label: t(locale, "overview.capabilities"),
      value: String(capabilities.length),
      meta: "@raiton/studio",
      icon: <Layers className="size-3.5 text-primary-soft" />,
      accent: true,
    },
    {
      label: t(locale, "overview.checks"),
      value: `${passedChecks} / ${checks.length}`,
      meta: t(locale, "app.status"),
      icon: <CheckCircle2 className="size-3.5 text-primary-soft" />,
    },
    {
      label: t(locale, "app.status"),
      value: `${statusLabel} · ${health?.auth?.mode ?? "—"}`,
      meta: health?.basePath ?? "/",
      icon: <ShieldCheck className="size-3.5 text-primary-soft" />,
    },
    {
      label: t(locale, "overview.version"),
      value: health?.version ?? "—",
      meta: health?.basePath ?? "/",
      icon: <Sparkles className="size-3.5 text-primary-soft" />,
      mono: true,
    },
  ]

  return (
    <section className="space-y-4">
      <MetricGroup aria-label={t(locale, "app.title")}>
        {stats.map((stat) => (
          <MetricGroupItem
            key={stat.label}
            label={stat.label}
            value={
              <span
                className={`block truncate ${
                  stat.mono ? "font-mono text-base" : "text-2xl"
                } ${stat.accent ? "text-primary" : "text-foreground"}`}
                title={stat.value}
              >
                {stat.value}
              </span>
            }
            context={stat.meta}
          />
        ))}
      </MetricGroup>

      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                <Layers className="size-3.5" aria-hidden="true" />
              </span>
              {t(locale, "capabilities.title")}
            </span>
          }
          actions={<StatusBadge variant="neutral">{capabilities.length}</StatusBadge>}
        >
          {capabilities.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {capabilities.map((capability) => (
                <li key={capability}>
                  <StatusBadge variant="info">
                    <span className="inline-flex size-1.5 rounded-full bg-primary" aria-hidden="true" />
                    {capability}
                  </StatusBadge>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title={t(locale, "common.none")} description={t(locale, "capabilities.none")} />
          )}
        </SectionCard>

        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                <Activity className="size-3.5" aria-hidden="true" />
              </span>
              {t(locale, "overview.pulse")}
            </span>
          }
          description={
            <>
              {passedChecks}/{checks.length || 0} {t(locale, "overview.checks").toLowerCase()}
            </>
          }
        >
          <div className="space-y-2">
            <div className="flex items-end justify-between gap-4">
              <p className="text-3xl font-semibold tracking-tight text-primary">{Math.round(ratio * 100)}%</p>
              <span className="text-[11px] text-muted-foreground">{t(locale, "overview.checks")}</span>
            </div>
            <Sparkline
              data={pulseSeries(ratio)}
              label={t(locale, "overview.pulse")}
              color="var(--color-primary)"
              className="h-36 w-full"
            />
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
            </span>
            {t(locale, "overview.checks")}
          </span>
        }
        actions={<StatusBadge variant="neutral">{checks.length}</StatusBadge>}
      >
        {checks.length > 0 ? (
          <ul className="space-y-1.5">
            {checks.map((check) => (
              <li
                key={check.name}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/30 px-3 py-2.5"
              >
                <span className="flex items-center gap-2">
                  <StatusBadge variant={checkTone(check.status)}>{check.status}</StatusBadge>
                  <span className="font-mono text-[12px] text-foreground">{check.name}</span>
                </span>
                <span className="text-right text-[11px] text-muted-foreground">{check.message}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={t(locale, "common.none")} description={t(locale, "overview.checksEmpty")} />
        )}
      </SectionCard>
    </section>
  )
}
