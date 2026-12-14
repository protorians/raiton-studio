import type {StudioLocale} from "../../i18n/index.ts"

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

export function Overview({health}: OverviewProps) {
  const capabilities = health?.capabilities ?? []
  return (
    <section className="grid gap-4 md:grid-cols-2">
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Capabilities</h2>
        {capabilities.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {capabilities.map((capability) => (
              <li key={capability} className="rounded-full border border-slate-200 px-3 py-1 text-sm">
                {capability}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-500">—</p>
        )}
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Checks</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {(health?.checks ?? []).map((check) => (
            <li key={check.name} className="flex items-start justify-between gap-3">
              <span className="font-mono text-xs">{check.name}</span>
              <span className="text-right text-slate-500">{check.message}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
