import {useEffect, useState} from "react"
import {apiGet} from "../../api/client.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

export function ObservabilityView({locale}: {locale: StudioLocale}) {
  const [summary, setSummary] = useState<Record<string, any> | null>(null)
  const [metrics, setMetrics] = useState<Array<Record<string, any>>>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      apiGet<Record<string, any>>("/observability/summary"),
      apiGet<Array<Record<string, any>>>("/observability/metrics?range=15m"),
    ])
      .then(([summaryData, metricsData]) => {
        setSummary(summaryData)
        setMetrics(metricsData)
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)))
  }, [])

  return (
    <section className="space-y-4">
      <div>
        <h2 className="mb-2 text-sm font-semibold">{t(locale, "observability.summary")}</h2>
        <pre className="max-h-64 overflow-auto rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
          {JSON.stringify(summary, null, 2)}
        </pre>
      </div>
      <div>
        <h2 className="mb-2 text-sm font-semibold">
          {t(locale, "observability.metrics")} ({metrics.length})
        </h2>
        <pre className="max-h-64 overflow-auto rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
          {JSON.stringify(metrics.slice(-5), null, 2)}
        </pre>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      ) : null}
    </section>
  )
}
