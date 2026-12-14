import {useCallback, useEffect, useState} from "react"
import {apiGet, apiPost} from "../../api/client.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface RequestTrace {
  requestId: string
  route: string
  status: number
  durationMs: number
  rootCause?: string
  timeline?: Array<{name: string; kind: string; durationMs: number; status?: string}>
}

export function DebugView({locale}: {locale: StudioLocale}) {
  const [requests, setRequests] = useState<RequestTrace[]>([])
  const [explained, setExplained] = useState<RequestTrace | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setRequests(await apiGet<RequestTrace[]>("/debug/requests?limit=50"))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function explain(id: string) {
    try {
      setExplained(await apiGet<RequestTrace>(`/debug/explain/${encodeURIComponent(id)}`))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function replay(id: string) {
    try {
      await apiPost(`/debug/replay/${encodeURIComponent(id)}`, {force: confirmed})
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  return (
    <section className="space-y-4">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
        {t(locale, "common.confirm")}
      </label>
      {error ? (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      ) : null}
      <ul className="space-y-2">
        {requests.map((request) => (
          <li
            key={request.requestId}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-800"
          >
            <span>
              <span className="font-mono text-xs">{request.requestId}</span> · {request.route} · {request.status} ·{" "}
              {request.durationMs}ms
            </span>
            <span className="flex gap-3">
              <button type="button" className="underline underline-offset-4" onClick={() => explain(request.requestId)}>
                {t(locale, "debug.explain")}
              </button>
              <button type="button" className="underline underline-offset-4" onClick={() => replay(request.requestId)}>
                {t(locale, "debug.replay")}
              </button>
            </span>
          </li>
        ))}
      </ul>
      {explained ? (
        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {t(locale, "debug.rootCause")}
          </h2>
          <p className="mt-1 text-sm">{explained.rootCause ?? "—"}</p>
          <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            {t(locale, "debug.timeline")}
          </h3>
          <ol className="mt-1 space-y-1 text-xs">
            {(explained.timeline ?? []).map((step) => (
              <li key={`${step.kind}-${step.name}-${step.durationMs}`}>
                {step.name} ({step.kind}) — {step.durationMs}ms {step.status ? `[${step.status}]` : ""}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  )
}
