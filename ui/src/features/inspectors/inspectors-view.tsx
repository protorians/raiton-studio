import {useEffect, useState} from "react"
import {apiGet, apiPost} from "../../api/client.ts"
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
}

export function InspectorsView({locale}: {locale: StudioLocale}) {
  const [queues, setQueues] = useState<Queue[]>([])
  const [selectedQueue, setSelectedQueue] = useState<string | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [events, setEvents] = useState<Array<Record<string, unknown>>>([])
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([apiGet<Queue[]>("/inspectors/queues"), apiGet<Array<Record<string, unknown>>>("/inspectors/events")])
      .then(([queueList, eventList]) => {
        setQueues(queueList)
        setEvents(eventList)
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)))
  }, [])

  async function openQueue(name: string) {
    setSelectedQueue(name)
    try {
      const page = await apiGet<{items: Job[]}>(`/inspectors/queues/${encodeURIComponent(name)}/jobs?limit=50`)
      setJobs(page.items)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function replay(job: Job) {
    try {
      await apiPost(`/inspectors/jobs/${encodeURIComponent(job.id)}/replay`, {force: false})
      setMessage(t(locale, "inspectors.replaying"))
      if (selectedQueue) await openQueue(selectedQueue)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h2 className="mb-2 text-sm font-semibold">{t(locale, "inspectors.queues")}</h2>
        <div className="flex flex-wrap gap-2">
          {queues.map((queue) => (
            <button
              key={queue.name}
              type="button"
              onClick={() => openQueue(queue.name)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-left text-sm dark:border-slate-700"
            >
              <span className="font-medium">{queue.name}</span>
              <span className="ml-2 text-xs text-slate-500">
                {queue.waiting}/{queue.active}/{queue.failed}/{queue.dlq}
              </span>
            </button>
          ))}
          {queues.length === 0 ? <p className="text-sm text-slate-500">{t(locale, "common.none")}</p> : null}
        </div>
      </div>
      {selectedQueue ? (
        <div>
          <h2 className="mb-2 text-sm font-semibold">
            {t(locale, "inspectors.jobs")} — {selectedQueue}
          </h2>
          <ul className="space-y-2">
            {jobs.map((job) => (
              <li
                key={job.id}
                className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-800"
              >
                <span>
                  <span className="font-mono text-xs">{job.id}</span> · {job.name} · {job.status} ({job.attempts})
                </span>
                <button type="button" className="underline underline-offset-4" onClick={() => replay(job)}>
                  {t(locale, "inspectors.replay")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      {error ? (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      ) : null}
      <div>
        <h2 className="mb-2 text-sm font-semibold">{t(locale, "inspectors.events")}</h2>
        <pre className="max-h-72 overflow-auto rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
          {JSON.stringify(events, null, 2)}
        </pre>
      </div>
    </section>
  )
}
