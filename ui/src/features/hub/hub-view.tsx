import {useEffect, useState} from "react"
import {apiGet} from "../../api/client.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface ProjectEntry {
  id: string
  name: string
  url: string
  environment: string
  health: string
  reachable: boolean
}

export function HubView({locale}: {locale: StudioLocale}) {
  const [projects, setProjects] = useState<ProjectEntry[]>([])
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([apiGet<{projects: ProjectEntry[]}>("/hub/projects"), apiGet<Record<string, unknown>>("/hub/summary")])
      .then(([projectsData, summaryData]) => {
        setProjects(projectsData.projects)
        setSummary(summaryData)
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)))
  }, [])

  return (
    <section className="space-y-4">
      <div>
        <h2 className="mb-2 text-sm font-semibold">{t(locale, "hub.summary")}</h2>
        <pre className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
          {JSON.stringify(summary, null, 2)}
        </pre>
      </div>
      <div>
        <h2 className="mb-2 text-sm font-semibold">{t(locale, "hub.projects")}</h2>
        {projects.length === 0 ? <p className="text-sm text-slate-500">{t(locale, "common.none")}</p> : null}
        <ul className="grid gap-3 md:grid-cols-2">
          {projects.map((project) => (
            <li key={project.id} className="rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-800">
              <p className="font-medium">{project.name}</p>
              <p className="text-xs text-slate-500">
                {project.environment} · {t(locale, "hub.health")}: {project.health}
              </p>
              <a
                className="mt-2 inline-block underline underline-offset-4"
                href={project.url}
                target="_blank"
                rel="noreferrer"
              >
                {t(locale, "hub.deepLink")}
              </a>
            </li>
          ))}
        </ul>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      ) : null}
    </section>
  )
}
