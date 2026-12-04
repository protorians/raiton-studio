import {useEffect, useState} from "react"
import {detectLocale, LOCALES, type StudioLocale, type StudioMessageKey, t} from "./i18n/index.ts"

interface Health {
  status?: "healthy" | "degraded" | "unhealthy"
  capabilities?: string[]
}

const STATUS_KEYS: Record<"healthy" | "degraded" | "unhealthy", StudioMessageKey> = {
  healthy: "status.healthy",
  degraded: "status.degraded",
  unhealthy: "status.unhealthy",
}

function statusClass(tone: "idle" | "ok" | "warn" | "bad"): string {
  switch (tone) {
    case "ok":
      return "bg-emerald-500"
    case "warn":
      return "bg-amber-500"
    case "bad":
      return "bg-rose-500"
    default:
      return "bg-slate-400"
  }
}

export function App() {
  const [locale, setLocale] = useState<StudioLocale>(() => detectLocale())
  const [health, setHealth] = useState<Health | null>(null)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    document.documentElement.lang = locale
    try {
      localStorage.setItem("raiton-studio.locale", locale)
    } catch {
      // Storage can be unavailable in private contexts; the locale still applies.
    }
  }, [locale])

  useEffect(() => {
    let active = true
    fetch("./api/health", {headers: {Accept: "application/json"}})
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: Health) => {
        if (active) setHealth(data)
      })
      .catch(() => {
        if (active) setUnavailable(true)
      })
    return () => {
      active = false
    }
  }, [])

  const tone = unavailable
    ? "bad"
    : !health
      ? "idle"
      : health.status === "healthy"
        ? "ok"
        : health.status === "degraded"
          ? "warn"
          : "bad"
  const statusLabel = unavailable
    ? t(locale, "status.unavailable")
    : health?.status
      ? t(locale, STATUS_KEYS[health.status])
      : t(locale, "status.checking")
  const capabilities = health?.capabilities ?? []

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-10 px-6 py-12">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              @raiton/studio
            </p>
            <h1 className="text-4xl font-semibold tracking-tight">{t(locale, "app.title")}</h1>
            <p className="max-w-2xl text-base text-slate-600 dark:text-slate-300">{t(locale, "app.subtitle")}</p>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <span className="sr-only">{t(locale, "locale.label")}</span>
            <select
              aria-label={t(locale, "locale.label")}
              value={locale}
              onChange={(event) => setLocale(event.target.value as StudioLocale)}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-slate-500 dark:border-slate-700 dark:bg-slate-900"
            >
              {LOCALES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </header>

        <main className="grid gap-6 md:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {t(locale, "app.status")}
            </h2>
            <p className="mt-4 flex items-center gap-3 text-2xl font-medium" aria-live="polite">
              <span aria-hidden="true" className={`h-3 w-3 rounded-full ${statusClass(tone)}`} />
              {statusLabel}
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {t(locale, "capabilities.title")}
            </h2>
            {capabilities.length > 0 ? (
              <ul className="mt-4 flex flex-wrap gap-2">
                {capabilities.map((capability) => (
                  <li
                    key={capability}
                    className="rounded-full border border-slate-200 px-3 py-1 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200"
                  >
                    {capability}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{t(locale, "capabilities.none")}</p>
            )}
          </section>
        </main>

        <footer className="mt-auto text-sm text-slate-500 dark:text-slate-400">
          <a className="underline underline-offset-4" href="https://github.com/protorians/raiton-studio" rel="noreferrer">
            {t(locale, "docs.link")}
          </a>
        </footer>
      </div>
    </div>
  )
}

export default App
