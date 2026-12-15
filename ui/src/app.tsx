import {
  Activity,
  Bot,
  Boxes,
  Bug,
  ChevronDown,
  Database,
  FlaskConical,
  Globe,
  LayoutDashboard,
  type LucideIcon,
  Menu,
  Network,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
  Sprout,
  Stethoscope,
  Table2,
  Workflow,
} from "lucide-react"
import {lazy, Suspense, useEffect, useId, useState} from "react"
import {apiRequest, clearAccessToken, getAccessToken, setAccessToken} from "./api/client.ts"
import {ErrorBoundary} from "./components/error-boundary.tsx"
import {PageHeader, StatusBadge} from "./components/overtrue/index.ts"
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Field,
  Input,
  Label,
  NativeSelect,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarProvider,
  SidebarTrigger,
  Spinner,
  TypographyMuted,
  useSidebar,
} from "./components/ui/index.ts"
import {type HealthLike, Overview} from "./features/overview/overview.tsx"
import {detectLocale, LOCALES, type StudioLocale, type StudioMessageKey, t} from "./i18n/index.ts"
import {basePathFromDocument, pathForTab, tabFromPath} from "./lib/routing.ts"

const AgentsView = lazy(() =>
  import("./features/agents/agents-view.tsx").then((module) => ({default: module.AgentsView})),
)
const ArchitectureView = lazy(() =>
  import("./features/architecture/architecture-view.tsx").then((module) => ({default: module.ArchitectureView})),
)
const ResourcesView = lazy(() =>
  import("./features/crud/resources-view.tsx").then((module) => ({default: module.ResourcesView})),
)
const DatabaseView = lazy(() =>
  import("./features/database/database-view.tsx").then((module) => ({default: module.DatabaseView})),
)
const DebugView = lazy(() => import("./features/debug/debug-view.tsx").then((module) => ({default: module.DebugView})))
const HubView = lazy(() => import("./features/hub/hub-view.tsx").then((module) => ({default: module.HubView})))
const InspectorsView = lazy(() =>
  import("./features/inspectors/inspectors-view.tsx").then((module) => ({default: module.InspectorsView})),
)
const ObservabilityView = lazy(() =>
  import("./features/observability/observability-view.tsx").then((module) => ({
    default: module.ObservabilityView,
  })),
)
const PipelinesView = lazy(() =>
  import("./features/pipelines/pipelines-view.tsx").then((module) => ({default: module.PipelinesView})),
)
const PlaygroundView = lazy(() =>
  import("./features/playground/playground-view.tsx").then((module) => ({default: module.PlaygroundView})),
)
const SeedsView = lazy(() => import("./features/seeds/seeds-view.tsx").then((module) => ({default: module.SeedsView})))
const DoctorView = lazy(() => import("./features/settings/doctor.tsx").then((module) => ({default: module.DoctorView})))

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
  | "diagnostics"

interface NavEntry {
  id: TabId
  capability: string | null
  label: StudioMessageKey
  icon: LucideIcon
}

const NAV: NavEntry[] = [
  {id: "overview", capability: null, label: "nav.overview", icon: LayoutDashboard},
  {id: "resources", capability: "crud", label: "nav.resources", icon: Table2},
  {id: "inspectors", capability: "inspectors", label: "nav.inspectors", icon: ScanSearch},
  {id: "playground", capability: "playground", label: "nav.playground", icon: FlaskConical},
  {id: "agents", capability: "agent-console", label: "nav.agents", icon: Bot},
  {id: "seeds", capability: "seeds", label: "nav.seeds", icon: Sprout},
  {id: "pipelines", capability: "pipelines", label: "nav.pipelines", icon: Workflow},
  {id: "architecture", capability: "architecture", label: "nav.architecture", icon: Network},
  {id: "debug", capability: "debug-tools", label: "nav.debug", icon: Bug},
  {id: "observability", capability: "observability", label: "nav.observability", icon: Activity},
  {id: "database", capability: "database", label: "nav.database", icon: Database},
  {id: "hub", capability: "hub", label: "nav.hub", icon: Boxes},
  {id: "diagnostics", capability: null, label: "nav.diagnostics", icon: Stethoscope},
]

const NAV_GROUPS: Array<{id: string; label: StudioMessageKey | null; icon: LucideIcon; items: TabId[]}> = [
  {id: "overview", label: null, icon: LayoutDashboard, items: ["overview"]},
  {
    id: "workspace",
    label: "nav.group.workspace",
    icon: Boxes,
    items: ["resources", "playground", "seeds", "pipelines", "architecture"],
  },
  {
    id: "operations",
    label: "nav.group.operations",
    icon: ShieldCheck,
    items: ["inspectors", "agents", "debug", "observability", "database", "hub", "diagnostics"],
  },
]

const TAB_IDS = NAV.map((entry) => entry.id)

const STATUS_KEYS: Record<"healthy" | "degraded" | "unhealthy", StudioMessageKey> = {
  healthy: "status.healthy",
  degraded: "status.degraded",
  unhealthy: "status.unhealthy",
}

const HEALTH_BADGE: Record<"idle" | "ok" | "warn" | "bad", "neutral" | "success" | "warning" | "error"> = {
  ok: "success",
  warn: "warning",
  bad: "error",
  idle: "neutral",
}

function BrandMark() {
  return (
    <span className="inline-grid size-8 shrink-0 place-items-center" aria-hidden="true">
      <svg viewBox="0 0 34 34" className="size-8">
        <title>Raiton Studio</title>
        <circle cx="17" cy="17" r="17" fill="#ffffff" />
        <circle cx="17" cy="17" r="12.5" fill="none" stroke="#0a0a10" strokeWidth="2.4" />
        <path d="M17 10.5a6.5 6.5 0 0 1 0 13" fill="none" stroke="#0a0a10" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="17" cy="17" r="2.2" fill="#ff7a1a" />
      </svg>
    </span>
  )
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark />
      <span className="text-sm font-semibold tracking-tight text-foreground">
        Raiton <span className="font-normal text-muted-foreground">Studio</span>
      </span>
    </div>
  )
}

interface NavProps {
  locale: StudioLocale
  visibleGroups: Array<{id: string; label: StudioMessageKey | null; icon: LucideIcon; items: NavEntry[]}>
  effectiveTab: TabId
  openGroups: ReadonlySet<string>
  onToggleGroup: (id: string, open: boolean) => void
  onNavigate: (id: TabId) => void
}

function StudioNavigation({locale, visibleGroups, effectiveTab, openGroups, onToggleGroup, onNavigate}: NavProps) {
  return (
    <nav aria-label="Studio" className="flex flex-col gap-1">
      {visibleGroups.map((group) => {
        if (!group.label) {
          const entry = group.items[0]
          if (!entry) return null
          const Icon = entry.icon
          return (
            <SidebarGroup key={group.id} className="py-0">
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={effectiveTab === entry.id}
                      aria-current={effectiveTab === entry.id ? "page" : undefined}
                      onClick={() => onNavigate(entry.id)}
                    >
                      <Icon aria-hidden="true" />
                      <span>{t(locale, entry.label)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )
        }
        const menuLabel = t(locale, group.label)
        const isOpen = openGroups.has(group.id)
        const isActive = group.items.some((entry) => entry.id === effectiveTab)
        const GroupIcon = group.icon
        return (
          <SidebarGroup key={group.id} className="py-0">
            <Collapsible open={isOpen} onOpenChange={(open) => onToggleGroup(group.id, open)}>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton className={isActive ? "is-active" : undefined} aria-expanded={isOpen}>
                        <GroupIcon aria-hidden="true" />
                        <span className="flex-1">{menuLabel}</span>
                        <ChevronDown
                          aria-hidden="true"
                          className={`size-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
                        />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div role="menu" aria-label={menuLabel}>
                        <SidebarMenuSub>
                          {group.items.map((entry) => {
                            const Icon = entry.icon
                            return (
                              <SidebarMenuItem key={entry.id}>
                                <SidebarMenuSubButton
                                  role="menuitem"
                                  isActive={effectiveTab === entry.id}
                                  aria-current={effectiveTab === entry.id ? "page" : undefined}
                                  onClick={() => onNavigate(entry.id)}
                                >
                                  <Icon aria-hidden="true" className="size-3.5 shrink-0" />
                                  <span>{t(locale, entry.label)}</span>
                                </SidebarMenuSubButton>
                              </SidebarMenuItem>
                            )
                          })}
                        </SidebarMenuSub>
                      </div>
                    </CollapsibleContent>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </Collapsible>
          </SidebarGroup>
        )
      })}
    </nav>
  )
}

interface AuthProps {
  locale: StudioLocale
  loopbackMode: boolean
  connected: boolean
  session: Session | null
  authError: boolean
  tokenInput: string
  setTokenInput: (value: string) => void
  onConnect: (event: React.FormEvent) => void
  onDisconnect: () => void
  tokenInMemory: boolean
}

function AuthPanel({
  locale,
  loopbackMode,
  connected,
  session,
  authError,
  tokenInput,
  setTokenInput,
  onConnect,
  onDisconnect,
  tokenInMemory,
}: AuthProps) {
  const tokenId = useId()
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          {t(locale, "auth.title")}
        </span>
        {connected && session ? (
          <span aria-hidden="true" className="inline-flex size-1.5 rounded-full bg-success" />
        ) : null}
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {t(locale, loopbackMode ? "auth.loopback" : "auth.memoryNote")}
      </p>
      {connected && session ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge variant="success">{t(locale, "auth.signedIn", {actor: session.actorId})}</StatusBadge>
          {session.tenantId ? (
            <StatusBadge variant="neutral">
              {t(locale, "common.tenant")}: {session.tenantId}
            </StatusBadge>
          ) : null}
        </div>
      ) : null}
      {authError ? (
        <Alert variant="destructive" className="px-2.5 py-2">
          <AlertDescription>{t(locale, "auth.error")}</AlertDescription>
        </Alert>
      ) : null}
      {connected ? (
        loopbackMode ? null : (
          <Button type="button" onClick={onDisconnect} variant="outline" size="sm" className="w-full">
            {t(locale, "auth.disconnect")}
          </Button>
        )
      ) : loopbackMode ? null : (
        <form onSubmit={onConnect} className="space-y-2">
          <Field>
            <Label htmlFor={tokenId}>{t(locale, "auth.token")}</Label>
            <Input
              id={tokenId}
              type="password"
              value={tokenInput}
              onChange={(event) => setTokenInput(event.target.value)}
              autoComplete="off"
              className="h-8 text-xs"
            />
          </Field>
          <Button type="submit" disabled={!tokenInput.trim()} size="sm" className="w-full">
            {t(locale, "auth.connect")}
          </Button>
        </form>
      )}
      {tokenInMemory ? <p className="sr-only">token-in-memory</p> : null}
    </div>
  )
}

function AppShell({
  locale,
  setLocale,
  health,
  unavailable,
  setHealthTick,
}: {
  locale: StudioLocale
  setLocale: (locale: StudioLocale) => void
  health: HealthLike | null
  unavailable: boolean
  setHealthTick: React.Dispatch<React.SetStateAction<number>>
}) {
  const [tab, setTab] = useState<TabId>(() => {
    const initial = tabFromPath(
      typeof window !== "undefined" ? window.location.pathname : "/",
      basePathFromDocument(),
      TAB_IDS,
    )
    return (initial as TabId | null) ?? "overview"
  })
  const [tokenInput, setTokenInput] = useState("")
  const [session, setSession] = useState<Session | null>(null)
  const [authError, setAuthError] = useState(false)
  const [connected, setConnected] = useState(false)
  const [openGroups, setOpenGroups] = useState<Set<string>>(
    () => new Set(NAV_GROUPS.filter((group) => group.label !== null).map((group) => group.id)),
  )
  const {mobileOpen, setMobileOpen} = useSidebar()

  useEffect(() => {
    if (typeof window === "undefined") return
    const onPopState = () => {
      const next = tabFromPath(window.location.pathname, basePathFromDocument(), TAB_IDS)
      setTab((next as TabId | null) ?? "overview")
    }
    window.addEventListener("popstate", onPopState)
    return () => window.removeEventListener("popstate", onPopState)
  }, [])

  useEffect(() => {
    if (openGroups.size === 0) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenGroups(new Set())
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [openGroups])

  function toggleGroup(id: string, open: boolean) {
    setOpenGroups((current) => {
      const next = new Set(current)
      if (open) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function navigate(next: TabId) {
    setTab(next)
    setMobileOpen(false)
    if (typeof window === "undefined" || typeof window.history?.pushState !== "function") return
    const target = pathForTab(health?.basePath || basePathFromDocument(), next)
    if (window.location.pathname !== target || window.location.search) {
      window.history.pushState(null, "", target)
    }
  }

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

  const navById = new Map(NAV.map((entry) => [entry.id, entry]))
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items
      .map((id) => navById.get(id))
      .filter((entry): entry is NavEntry => Boolean(entry))
      .filter((entry) => !entry.capability || capabilities.includes(entry.capability)),
  })).filter((group) => group.items.length > 0)
  const activeEntry = NAV.find((entry) => entry.id === tab)
  const effectiveTab: TabId =
    tab === "overview" ||
    !capabilities.length ||
    !activeEntry?.capability ||
    capabilities.includes(activeEntry.capability)
      ? tab
      : "overview"
  const tokenInMemory = getAccessToken() !== null
  const actorInitial = session?.actorId ? session.actorId.slice(0, 1).toUpperCase() : null
  const activeEntryMeta = NAV.find((entry) => entry.id === effectiveTab) ?? NAV[0]
  const pageTitle = effectiveTab === "overview" ? t(locale, "app.title") : t(locale, activeEntryMeta.label)
  const pageDescription =
    effectiveTab === "overview"
      ? t(locale, "app.subtitle")
      : `${t(locale, "app.title")} · ${t(locale, activeEntryMeta.label)}`
  const fillsViewport = effectiveTab === "pipelines" || effectiveTab === "architecture"

  const authProps: AuthProps = {
    locale,
    loopbackMode,
    connected,
    session,
    authError,
    tokenInput,
    setTokenInput,
    onConnect: connect,
    onDisconnect: disconnect,
    tokenInMemory,
  }

  return (
    <div className="flex h-svh overflow-hidden bg-background text-foreground">
      <Sidebar className="hidden h-svh shrink-0 md:flex">
        <SidebarHeader className="border-b border-sidebar-border">
          <Brand />
          <TypographyMuted className="text-[10px] uppercase tracking-[0.18em] text-sidebar-foreground/50">
            @raiton/studio
          </TypographyMuted>
        </SidebarHeader>
        <SidebarContent>
          <StudioNavigation
            locale={locale}
            visibleGroups={visibleGroups}
            effectiveTab={effectiveTab}
            openGroups={openGroups}
            onToggleGroup={toggleGroup}
            onNavigate={navigate}
          />
        </SidebarContent>
        <SidebarFooter>
          <AuthPanel {...authProps} />
        </SidebarFooter>
      </Sidebar>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="z-20 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background px-4 sm:px-6">
          <Button
            variant="outline"
            size="icon-sm"
            className="md:hidden"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="size-4" />
          </Button>
          <SidebarTrigger className="hidden md:inline-flex" />
          <Breadcrumb className="min-w-0">
            <BreadcrumbList>
              <BreadcrumbItem className="hidden sm:inline-flex">
                <span className="text-muted-foreground">Raiton Studio</span>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="hidden sm:block" />
              <BreadcrumbItem>
                <BreadcrumbPage className="truncate font-mono">{effectiveTab}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <div className="ml-auto flex items-center gap-2">
            <StatusBadge variant={HEALTH_BADGE[tone]} live={tone === "ok"} className="px-2.5 py-1" aria-live="polite">
              {statusLabel}
            </StatusBadge>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setHealthTick((value) => value + 1)}
              aria-label={t(locale, "common.refresh")}
              title={t(locale, "common.refresh")}
            >
              <RefreshCw className="size-3.5" />
            </Button>
            <div className="relative inline-flex items-center">
              <Globe
                className="pointer-events-none absolute left-2.5 z-10 size-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              <NativeSelect
                aria-label={t(locale, "locale.label")}
                value={locale}
                onChange={(event) => setLocale(event.target.value as StudioLocale)}
                className="h-8 w-[84px] cursor-pointer pl-7 pr-6 text-xs"
              >
                {LOCALES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </NativeSelect>
            </div>
            {actorInitial ? (
              <Avatar>
                <AvatarFallback aria-hidden="true">{actorInitial}</AvatarFallback>
              </Avatar>
            ) : (
              <span className="inline-flex size-8 items-center justify-center rounded-full border border-border text-muted-foreground">
                <Activity className="size-3.5" aria-hidden="true" />
              </span>
            )}
          </div>
        </header>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto px-4 py-5 sm:px-6 lg:px-8">
          <div
            className={`mx-auto flex w-full flex-col gap-5 ${
              fillsViewport ? "min-h-0 max-w-none flex-1" : "max-w-[1440px]"
            }`}
          >
            {/** 
            <PageHeader
              eyebrow="@raiton/studio"
              title={pageTitle}
              description={pageDescription}
              actions={
                <>
                  {health?.version ? (
                    <StatusBadge variant="neutral" className="font-mono">
                      v{health.version}
                    </StatusBadge>
                  ) : null}
                  {health?.capabilities?.length ? (
                    <StatusBadge variant="info">
                      {t(locale, "overview.capabilities")}: {health.capabilities.length}
                    </StatusBadge>
                  ) : null}
                  <Button variant="outline" size="sm" asChild>
                    <a href="https://github.com/protorians/raiton-studio" target="_blank" rel="noreferrer">
                      {t(locale, "docs.link")}
                    </a>
                  </Button>
                </>
              }
            />
            */}

            <ErrorBoundary key={effectiveTab} message={t(locale, "error.boundary")}>
              <Suspense
                fallback={
                  <div className="flex items-center justify-center py-16">
                    <Spinner aria-label={t(locale, "common.loading")} />
                  </div>
                }
              >
                {effectiveTab === "overview" ? (
                  <Overview locale={locale} health={health} unavailable={unavailable} />
                ) : null}
                {effectiveTab === "resources" ? <ResourcesView locale={locale} /> : null}
                {effectiveTab === "inspectors" ? <InspectorsView locale={locale} /> : null}
                {effectiveTab === "playground" ? <PlaygroundView locale={locale} /> : null}
                {effectiveTab === "agents" ? <AgentsView locale={locale} /> : null}
                {effectiveTab === "seeds" ? <SeedsView locale={locale} /> : null}
                {effectiveTab === "pipelines" ? <PipelinesView locale={locale} /> : null}
                {effectiveTab === "architecture" ? <ArchitectureView locale={locale} /> : null}
                {effectiveTab === "debug" ? <DebugView locale={locale} /> : null}
                {effectiveTab === "observability" ? <ObservabilityView locale={locale} /> : null}
                {effectiveTab === "database" ? <DatabaseView locale={locale} /> : null}
                {effectiveTab === "hub" ? <HubView locale={locale} /> : null}
                {effectiveTab === "diagnostics" ? <DoctorView locale={locale} /> : null}
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-4 text-[11px] text-muted-foreground sm:px-6 lg:px-8">
          <span>@raiton/studio{health?.version ? ` · v${health.version}` : ""}</span>
          <a
            className="underline underline-offset-4 transition-colors hover:text-foreground"
            href="https://github.com/protorians/raiton-studio"
            target="_blank"
            rel="noreferrer"
          >
            {t(locale, "docs.link")}
          </a>
        </footer>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-sidebar-border p-4 pr-12">
              <div>
                <SheetTitle className="sr-only">{t(locale, "app.title")}</SheetTitle>
                <SheetDescription className="sr-only">{t(locale, "app.subtitle")}</SheetDescription>
                <Brand />
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <StudioNavigation
                locale={locale}
                visibleGroups={visibleGroups}
                effectiveTab={effectiveTab}
                openGroups={openGroups}
                onToggleGroup={toggleGroup}
                onNavigate={navigate}
              />
              <Separator className="my-3" />
              <AuthPanel {...authProps} />
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

export function App() {
  const [locale, setLocale] = useState<StudioLocale>(() => detectLocale())
  const [health, setHealth] = useState<HealthLike | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [healthTick, setHealthTick] = useState(0)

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
    fetch(`./api/health?refresh=${healthTick}`, {headers: {Accept: "application/json"}})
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
  }, [healthTick])

  return (
    <SidebarProvider>
      <AppShell
        locale={locale}
        setLocale={setLocale}
        health={health}
        unavailable={unavailable}
        setHealthTick={setHealthTick}
      />
    </SidebarProvider>
  )
}

export default App
