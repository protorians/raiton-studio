import {useCallback, useEffect, useState} from "react"
import {apiGet, apiPost} from "../../api/client.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface AgentRun {
  id: string
  agentId: string
  status: string
  cost?: number
}

export function AgentsView({locale}: {locale: StudioLocale}) {
  const [runs, setRuns] = useState<AgentRun[]>([])
  const [error, setError] = useState<string | null>(null)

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

  async function decide(run: AgentRun, approved: boolean) {
    try {
      await apiPost(`/agents/runs/${encodeURIComponent(run.id)}/approve`, {approved})
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold">{t(locale, "agents.runs")}</h2>
      {runs.length === 0 ? <p className="text-sm text-slate-500">{t(locale, "common.none")}</p> : null}
      <ul className="space-y-2">
        {runs.map((run) => (
          <li
            key={run.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-800"
          >
            <span>
              <span className="font-mono text-xs">{run.id}</span> · {run.agentId} · {run.status}
              {run.cost !== undefined ? ` · $${run.cost}` : ""}
            </span>
            {run.status === "awaiting-approval" ? (
              <span className="flex gap-3">
                <button type="button" className="underline underline-offset-4" onClick={() => decide(run, true)}>
                  {t(locale, "agents.approve")}
                </button>
                <button
                  type="button"
                  className="text-rose-600 underline underline-offset-4"
                  onClick={() => decide(run, false)}
                >
                  {t(locale, "agents.reject")}
                </button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      ) : null}
    </section>
  )
}
