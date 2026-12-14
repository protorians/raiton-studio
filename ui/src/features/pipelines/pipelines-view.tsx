import {useEffect, useState} from "react"
import {apiGet} from "../../api/client.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

export function PipelinesView({locale}: {locale: StudioLocale}) {
  const [routes, setRoutes] = useState<Array<Record<string, any>>>([])
  const [graph, setGraph] = useState<{nodes: Array<Record<string, any>>; edges: Array<Record<string, any>>} | null>(
    null,
  )
  const [ecosystem, setEcosystem] = useState<Record<string, unknown> | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      apiGet<Array<Record<string, any>>>("/pipelines/routes"),
      apiGet<{nodes: Array<Record<string, any>>; edges: Array<Record<string, any>>}>("/pipelines/graph"),
      apiGet<Record<string, unknown>>("/pipelines/ecosystem"),
    ])
      .then(([routeList, graphData, ecosystemData]) => {
        setRoutes(routeList)
        setGraph(graphData)
        setEcosystem(ecosystemData)
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)))
  }, [])

  return (
    <section className="space-y-5">
      <div>
        <h2 className="mb-2 text-sm font-semibold">{t(locale, "pipelines.routes")}</h2>
        {routes.length === 0 ? <p className="text-sm text-slate-500">{t(locale, "common.none")}</p> : null}
        <ul className="space-y-2">
          {routes.map((route) => (
            <li
              key={route.routeId}
              className="rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-800"
            >
              <span className="font-mono text-xs">{route.routeId}</span> — {route.controller}.{route.handler}
              <span className="ml-2 text-xs text-slate-500">
                {[...(route.middleware ?? []), ...(route.guards ?? []), ...(route.validation ?? [])]
                  .map((step: any) => step.name)
                  .join(" → ")}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className="mb-2 text-sm font-semibold">{t(locale, "pipelines.graph")}</h2>
        <pre className="max-h-64 overflow-auto rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
          {JSON.stringify({nodes: graph?.nodes.length ?? 0, edges: graph?.edges.length ?? 0}, null, 2)}
        </pre>
      </div>
      <div>
        <h2 className="mb-2 text-sm font-semibold">{t(locale, "pipelines.ecosystem")}</h2>
        <pre className="max-h-64 overflow-auto rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
          {JSON.stringify(ecosystem, null, 2)}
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
