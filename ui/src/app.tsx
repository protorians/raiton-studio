import {useCallback, useEffect, useState} from "react"
import {apiRequest, clearAccessToken, getAccessToken, setAccessToken} from "./api/client.ts"
import {ErrorBoundary} from "./components/error-boundary.tsx"
import {AgentsView} from "./features/agents/agents-view.tsx"
import {ArchitectureView} from "./features/architecture/architecture-view.tsx"
import {ResourcesView} from "./features/crud/resources-view.tsx"
import {DatabaseView} from "./features/database/database-view.tsx"
import {DebugView} from "./features/debug/debug-view.tsx"
import {HubView} from "./features/hub/hub-view.tsx"
import {InspectorsView} from "./features/inspectors/inspectors-view.tsx"
import {ObservabilityView} from "./features/observability/observability-view.tsx"
import {type HealthLike, Overview} from "./features/overview/overview.tsx"
import {PipelinesView} from "./features/pipelines/pipelines-view.tsx"
import {PlaygroundView} from "./features/playground/playground-view.tsx"
import {SeedsView} from "./features/seeds/seeds-view.tsx"
import {detectLocale, LOCALES, type StudioLocale, type StudioMessageKey, t} from "./i18n/index.ts"

interface Session {
  actorId: string
  tenantId: string | null
  scopes: string[]
  capabilities: string[]
}

type TabId =
  | "overview"
  | "resources"
  | "inspectors"
  | "playground"
  | "agents"
  | "seeds"
  | "pipelines"
  | "architecture"
  | "debug"
  | "observability"
  | "database"
  | "hub"

const NAV: Array<{id: TabId; capability: string | null; label: StudioMessageKey}> = [
  {id: "overview", capability: null, label: "nav.overview"},
  {id: "resources", capability: "crud", label: "nav.resources"},
  {id: "inspectors", capability: "inspectors", label: "nav.inspectors"},
  {id: "playground", capability: "playground", label: "nav.playground"},
  {id: "agents", capability: "agent-console", label: "nav.agents"},
  {id: "seeds", capability: "seeds", label: "nav.seeds"},
  {id: "pipelines", capability: "pipelines", label: "nav.pipelines"},
  {id: "architecture", capability: "architecture", label: "nav.architecture"},
  {id: "debug", capability: "debug-tools", label: "nav.debug"},
  {id: "observability", capability: "observability", label: "nav.observability"},
  {id: "database", capability: "database", label: "nav.database"},
  {id: "hub", capability: "hub", label: "nav.hub"},
]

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
  const [health, setHealth] = useState<HealthLike | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [tab, setTab] = useState<TabId>("overview")
  const [tokenInput, setTokenInput] = useState("")
  const [session, setSession] = useState<Session | null>(null)
  const [authError, setAuthError] = useState(false)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    document.documentElement.lang = locale
    try {
      localStorage.setItem("raiton-studio.locale", locale)
    } catch {
      // Storage can be unavailable in private contexts; the locale still applies.
    }
  }, [locale])

  const loadHealth = useCallback(() => {
    let active = true
    fetch("./api/health", {headers: {Accept: "application/json"}})
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: HealthLike) => {
        if (active) {
          setHealth(data)
          setUnavailable(false)
        }
      })
      .catch(() => {
        if (active) setUnavailable(true)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => loadHealth(), [loadHealth])

  const loopbackMode = health?.auth?.mode === "loopback"

  useEffect(() => {
    if (!loopbackMode) return
    let active = true
    apiRequest<Session>("/session")
      .then((next) => {
        if (!active) return
        setSession(next)
        setConnected(true)
        setAuthError(false)
      })
      .catch(() => {
        if (active) setAuthError(true)
      })
    return () => {
      active = false
    }
  }, [loopbackMode])

  const capabilities = health?.capabilities ?? session?.capabilities ?? []

  async function connect(event: React.FormEvent) {
    event.preventDefault()
    setAuthError(false)
    setAccessToken(tokenInput)
    try {
      const next = await apiRequest<Session>("/session")
      setSession(next)
      setConnected(true)
      setTokenInput("")
    } catch {
      clearAccessToken()
      setSession(null)
      setConnected(false)
      setAuthError(true)
    }
  }

  function disconnect() {
    clearAccessToken()
    setSession(null)
    setConnected(false)
  }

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

  const visibleNav = NAV.filter((entry) => !entry.capability || capabilities.includes(entry.capability))
  const tokenInMemory = getAccessToken() !== null

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-6 px-6 py-8">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              @raiton/studio
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">{t(locale, "app.title")}</h1>
            <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-300">{t(locale, "app.subtitle")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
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
            <div className="flex items-center gap-2 text-sm" aria-live="polite">
              <span aria-hidden="true" className={`h-3 w-3 rounded-full ${statusClass(tone)}`} />
              {statusLabel}
            </div>
          </div>
        </header>

        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {t(locale, "auth.title")}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {t(locale, loopbackMode ? "auth.loopback" : "auth.memoryNote")}
              </p>
              {connected && session ? (
                <p className="mt-1 text-sm text-emerald-700">
                  {t(locale, "auth.signedIn", {actor: session.actorId})}
                  {session.tenantId ? ` · ${t(locale, "common.tenant")}: ${session.tenantId}` : ""}
                </p>
              ) : null}
              {authError ? (
                <p role="alert" className="mt-1 text-sm text-rose-600">
                  {t(locale, "auth.error")}
                </p>
              ) : null}
            </div>
            {connected ? (
              loopbackMode ? null : (
                <button
                  type="button"
                  onClick={disconnect}
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700"
                >
                  {t(locale, "auth.disconnect")}
                </button>
              )
            ) : loopbackMode ? null : (
              <form onSubmit={connect} className="flex flex-wrap items-end gap-2">
                <label className="block space-y-1 text-sm">
                  <span>{t(locale, "auth.token")}</span>
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(event) => setTokenInput(event.target.value)}
                    autoComplete="off"
                    className="w-64 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
                <button
                  type="submit"
                  disabled={!tokenInput.trim()}
                  className="rounded-md bg-slate-900 px-4 py-1.5 text-sm text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
                >
                  {t(locale, "auth.connect")}
                </button>
              </form>
            )}
          </div>
          {tokenInMemory ? <p className="sr-only">token-in-memory</p> : null}
        </section>

        <div className="flex flex-1 flex-col gap-6 md:flex-row">
          <nav aria-label="Studio" className="flex flex-wrap gap-2 md:w-48 md:flex-col">
            {visibleNav.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setTab(entry.id)}
                aria-current={tab === entry.id ? "page" : undefined}
                className={`rounded-md px-3 py-2 text-left text-sm ${
                  tab === entry.id
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                    : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {t(locale, entry.label)}
              </button>
            ))}
          </nav>

          <main className="min-w-0 flex-1 space-y-4">
            <ErrorBoundary key={tab} message={t(locale, "error.boundary")}>
              {tab === "overview" ? <Overview locale={locale} health={health} unavailable={unavailable} /> : null}
              {tab === "resources" ? <ResourcesView locale={locale} /> : null}
              {tab === "inspectors" ? <InspectorsView locale={locale} /> : null}
              {tab === "playground" ? <PlaygroundView locale={locale} /> : null}
              {tab === "agents" ? <AgentsView locale={locale} /> : null}
              {tab === "seeds" ? <SeedsView locale={locale} /> : null}
              {tab === "pipelines" ? <PipelinesView locale={locale} /> : null}
              {tab === "architecture" ? <ArchitectureView locale={locale} /> : null}
              {tab === "debug" ? <DebugView locale={locale} /> : null}
              {tab === "observability" ? <ObservabilityView locale={locale} /> : null}
              {tab === "database" ? <DatabaseView locale={locale} /> : null}
              {tab === "hub" ? <HubView locale={locale} /> : null}
            </ErrorBoundary>
          </main>
        </div>

        <footer className="mt-auto text-sm text-slate-500 dark:text-slate-400">
          <a
            className="underline underline-offset-4"
            href="https://github.com/protorians/raiton-studio"
            rel="noreferrer"
          >
            {t(locale, "docs.link")}
          </a>
        </footer>
      </div>
    </div>
  )
}

export default App
