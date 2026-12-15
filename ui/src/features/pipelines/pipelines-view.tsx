import {Clock, GitBranch, Layers, Zap} from "lucide-react"
import {useEffect, useMemo, useState} from "react"
import {apiGet, apiPost} from "../../api/client.ts"
import {FilterToolbar} from "../../components/arc/index.ts"
import {FlowCanvas, type FlowColumnModel, type FlowNodeModel, type FlowTone} from "../../components/flow-canvas.tsx"
import {
  IconBell,
  IconBot,
  IconCheck,
  IconClock,
  IconDatabase,
  IconFile,
  IconGitBranch,
  IconLayers,
  IconNetwork,
  IconPlay,
  IconShield,
  IconSliders,
  IconSparkles,
  IconX,
  IconZap,
} from "../../components/icons.tsx"
import {
  EmptyState,
  FilterTabs,
  JsonViewer,
  ResourceProgress,
  SectionCard,
  StatusBadge,
} from "../../components/overtrue/index.ts"
import {Alert, AlertDescription, Button} from "../../components/ui/index.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface PipelineStep {
  name: string
  kind?: string
  durationMs?: number
  source?: string
  metadata?: Record<string, unknown>
}

interface RoutePipeline {
  routeId: string
  controller: string
  handler: string
  source?: string
  middleware?: PipelineStep[]
  guards?: PipelineStep[]
  validation?: PipelineStep[]
  cache?: PipelineStep
  events?: string[]
  jobs?: string[]
  origin?: string
}

interface GraphNode {
  id: string
  type: string
  label: string
  module?: string
  origin?: string
  metadata?: Record<string, unknown>
}

interface GraphEdge {
  id: string
  source: string
  target: string
  label?: string
  kind?: string
}

interface PipelineGraph {
  nodes: GraphNode[]
  edges: GraphEdge[]
  stats?: {nodes: number; edges: number; routes: number; byType: Record<string, number>}
  truncated?: boolean
  warning?: string
}

interface TimelineResponse {
  routeId: string
  timeline: Array<{name: string; kind: string; durationMs?: number; status?: string}>
}

interface ContractChange {
  path: string
  kind: string
  breaking: boolean
  before?: unknown
  after?: unknown
}

interface ContractDiff {
  routeId: string
  direction?: string
  breaking: boolean
  changes: ContractChange[]
}

interface ManifestDiff {
  baselineAt: string
  currentAt: string
  breaking: boolean
  contracts: ContractDiff[]
  routes: {added: string[]; removed: string[]; changed: string[]}
  plugins: {added: string[]; removed: string[]}
  resources: {added: string[]; removed: string[]}
  hooks: {added: string[]; removed: string[]}
  queues: {added: string[]; removed: string[]}
}

const NODE_COLUMNS = [
  "route",
  "middleware",
  "guard",
  "validation",
  "cache",
  "handler",
  "controller",
  "event",
  "job",
  "plugin",
  "hook",
  "queue",
  "module",
  "resource",
]

const NODE_COLUMN_LABELS: Record<string, string> = {
  route: "Routes",
  middleware: "Middleware",
  guard: "Guards",
  validation: "Validation",
  cache: "Cache",
  handler: "Handlers",
  controller: "Controllers",
  event: "Events",
  job: "Jobs",
  plugin: "Plugins",
  hook: "Hooks",
  queue: "Queues",
  module: "Modules",
  resource: "Resources",
}

const TYPE_TONES: Record<string, FlowTone> = {
  route: "orange",
  controller: "blue",
  middleware: "cyan",
  guard: "rose",
  validation: "violet",
  cache: "amber",
  handler: "green",
  event: "rose",
  job: "amber",
  plugin: "green",
  hook: "violet",
  queue: "amber",
  module: "cyan",
  resource: "slate",
}

const STEP_TYPES = new Set(["middleware", "guard", "validation", "cache"])

function nodeTone(type: string): FlowTone {
  return TYPE_TONES[type] ?? "slate"
}

function nodeIcon(type: string) {
  switch (type) {
    case "route":
      return <IconGitBranch />
    case "controller":
    case "module":
      return <IconLayers />
    case "middleware":
      return <IconSliders />
    case "guard":
      return <IconShield />
    case "validation":
      return <IconCheck />
    case "cache":
      return <IconClock />
    case "handler":
      return <IconPlay />
    case "event":
      return <IconZap />
    case "job":
      return <IconClock />
    case "plugin":
      return <IconSparkles />
    case "hook":
      return <IconBot />
    case "queue":
      return <IconBell />
    case "resource":
      return <IconDatabase />
    default:
      return <IconFile />
  }
}

function shortFile(value: string): string {
  return value.split(/[\\/]/).filter(Boolean).pop() ?? value
}

function nodeSubtitle(node: GraphNode, routeMap: Map<string, RoutePipeline>): string {
  const metadata = node.metadata ?? {}
  const route = node.type === "route" ? routeMap.get(node.label) : undefined
  if (node.type === "route") {
    if (route) return `→ ${route.controller}.${route.handler}`
    if (typeof metadata.controller === "string" && typeof metadata.handler === "string") {
      return `→ ${metadata.controller}.${metadata.handler}`
    }
  }
  if (STEP_TYPES.has(node.type)) {
    const bits: string[] = []
    if (typeof metadata.durationMs === "number") bits.push(`${metadata.durationMs}ms`)
    if (typeof metadata.source === "string" && metadata.source) bits.push(shortFile(metadata.source))
    if (typeof metadata.routeId === "string" && metadata.routeId) bits.push(metadata.routeId)
    if (bits.length > 0) return bits.join(" · ")
  }
  if (node.type === "handler") {
    const bits: string[] = []
    if (typeof metadata.source === "string" && metadata.source) bits.push(shortFile(metadata.source))
    if (typeof metadata.routeId === "string" && metadata.routeId) bits.push(metadata.routeId)
    if (bits.length > 0) return bits.join(" · ")
  }
  if (node.type === "controller") {
    const routes = Array.isArray(metadata.routes) ? metadata.routes : []
    if (routes.length > 0) return `${routes.length} route${routes.length > 1 ? "s" : ""}`
  }
  if (typeof metadata.description === "string" && metadata.description) return metadata.description
  if (typeof metadata.routeId === "string" && metadata.routeId) return metadata.routeId
  if (typeof metadata.event === "string" && metadata.event) return metadata.event
  if (typeof metadata.job === "string" && metadata.job) return metadata.job
  if (typeof metadata.phase === "string" && metadata.phase) return metadata.phase
  if (typeof metadata.module === "string" && metadata.module) return metadata.module
  if (typeof metadata.version === "string" && metadata.version) return `v${metadata.version}`
  return node.origin ?? node.module ?? node.type
}

export function PipelinesView({locale}: {locale: StudioLocale}) {
  const [routes, setRoutes] = useState<RoutePipeline[]>([])
  const [graph, setGraph] = useState<PipelineGraph | null>(null)
  const [ecosystem, setEcosystem] = useState<Record<string, any> | null>(null)
  const [diff, setDiff] = useState<ManifestDiff | null>(null)
  const [timeline, setTimeline] = useState<TimelineResponse | null>(null)
  const [selectedNode, setSelectedNode] = useState<string | null>(null)
  const [moduleFilter, setModuleFilter] = useState("")
  const [kindFilter, setKindFilter] = useState("")
  const [view, setView] = useState<"map" | "isometric" | "list">("map")
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  async function loadGraph(module: string, kind: string) {
    const params = new URLSearchParams()
    if (module.trim()) params.set("module", module.trim())
    if (kind) params.set("kind", kind)
    const suffix = params.toString() ? `?${params.toString()}` : ""
    const data = await apiGet<PipelineGraph>(`/pipelines/graph${suffix}`)
    setGraph(data)
  }

  useEffect(() => {
    Promise.all([
      apiGet<RoutePipeline[]>("/pipelines/routes"),
      apiGet<PipelineGraph>("/pipelines/graph"),
      apiGet<Record<string, any>>("/pipelines/ecosystem"),
      apiGet<ManifestDiff>("/pipelines/diff"),
    ])
      .then(([routeList, graphData, ecosystemData, diffData]) => {
        setRoutes(routeList)
        setGraph(graphData)
        setEcosystem(ecosystemData)
        setDiff(diffData)
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)))
  }, [])

  const routeMap = useMemo(() => new Map(routes.map((route) => [route.routeId, route])), [routes])
  const graphNodes = graph?.nodes ?? []
  const graphEdges = graph?.edges ?? []
  const nodeById = useMemo(() => new Map(graphNodes.map((node) => [node.id, node])), [graphNodes])
  const nodeDegree = useMemo(() => {
    const degrees = new Map<string, number>()
    for (const edge of graphEdges) {
      degrees.set(edge.source, (degrees.get(edge.source) ?? 0) + 1)
      degrees.set(edge.target, (degrees.get(edge.target) ?? 0) + 1)
    }
    return degrees
  }, [graphEdges])

  const columns = useMemo<FlowColumnModel[]>(() => {
    const groups = new Map<string, GraphNode[]>()
    for (const type of NODE_COLUMNS) groups.set(type, [])
    for (const node of graphNodes) {
      if (!groups.has(node.type)) groups.set(node.type, [])
      groups.get(node.type)!.push(node)
    }
    const order = [...NODE_COLUMNS, ...[...groups.keys()].filter((type) => !NODE_COLUMNS.includes(type))]
    return order
      .filter((type) => (groups.get(type) ?? []).length > 0)
      .map((type) => ({
        id: type,
        label: NODE_COLUMN_LABELS[type] ?? type,
        nodes: (groups.get(type) ?? []).map<FlowNodeModel>((node) => ({
          id: node.id,
          label: node.label,
          eyebrow: node.type,
          subtitle: nodeSubtitle(node, routeMap),
          tone: nodeTone(node.type),
          status: node.type === "job" || node.type === "event" ? "warn" : "ok",
          ariaLabel: `${node.label}, ${node.type}`,
          icon: nodeIcon(node.type),
          weight: 1 + Math.min(8, nodeDegree.get(node.id) ?? 0),
        })),
      }))
  }, [graphNodes, nodeDegree, routeMap])

  const selectedNodeData = selectedNode ? (nodeById.get(selectedNode) ?? null) : null
  const selectedOutgoing = selectedNodeData ? graphEdges.filter((edge) => edge.source === selectedNodeData.id) : []
  const selectedIncoming = selectedNodeData ? graphEdges.filter((edge) => edge.target === selectedNodeData.id) : []

  const nodeTypeCount = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const node of graphNodes) counts[node.type] = (counts[node.type] ?? 0) + 1
    return counts
  }, [graphNodes])

  const stepCount = useMemo(
    () => graphNodes.filter((node) => STEP_TYPES.has(node.type) || node.type === "handler").length,
    [graphNodes],
  )

  async function updateGraphFilters(nextModule: string, nextKind: string) {
    setModuleFilter(nextModule)
    setKindFilter(nextKind)
    setError(null)
    try {
      await loadGraph(nextModule, nextKind)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  const moduleOptions = useMemo(
    () => [...new Set(graphNodes.map((node) => node.module).filter((value): value is string => Boolean(value)))].sort(),
    [graphNodes],
  )

  async function openTimeline(routeId: string) {
    setError(null)
    try {
      setTimeline(await apiGet<TimelineResponse>(`/pipelines/routes/${encodeURIComponent(routeId)}/timeline`))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function captureBaseline() {
    setError(null)
    setMessage(null)
    try {
      await apiPost("/pipelines/snapshot", {})
      setDiff(await apiGet<ManifestDiff>("/pipelines/diff"))
      setMessage(t(locale, "pipelines.snapshotDone"))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  const ecosystemPlugins = Array.isArray(ecosystem?.plugins) ? ecosystem.plugins : []
  const ecosystemHooks = Array.isArray(ecosystem?.hooks) ? ecosystem.hooks : []
  const ecosystemEvents = Array.isArray(ecosystem?.events) ? ecosystem.events : []
  const ecosystemQueues = Array.isArray(ecosystem?.queues) ? ecosystem.queues : []

  const detailBody = selectedNodeData ? (
    <div className="space-y-4">
      <div className="flow-detail-head">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            {selectedNodeData.type}
          </p>
          <h3 className="mt-1.5 text-sm font-semibold text-foreground">{selectedNodeData.label}</h3>
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            {selectedNodeData.module ? `${selectedNodeData.module}` : ""}
            {selectedNodeData.module && selectedNodeData.origin ? " · " : ""}
            {selectedNodeData.origin ?? ""}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          className="size-7"
          aria-label={t(locale, "graph.close")}
          onClick={() => setSelectedNode(null)}
        >
          <IconX className="size-3.5" />
        </Button>
      </div>
      {selectedNodeData.metadata && Object.keys(selectedNodeData.metadata).length > 0 ? (
        <section className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
            {t(locale, "graph.metadata")}
          </p>
          <JsonViewer
            data={selectedNodeData.metadata}
            rootName="metadata"
            defaultExpandDepth={2}
            maxHeight={240}
            title={t(locale, "graph.metadata")}
          />
        </section>
      ) : null}
      <section>
        <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          {t(locale, "architecture.outgoing")}
        </p>
        <ul className="space-y-1.5 text-[11.5px]">
          {selectedOutgoing.map((edge) => (
            <li key={edge.id}>
              <button
                type="button"
                className="text-left text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                onClick={() => setSelectedNode(edge.target)}
              >
                → {nodeById.get(edge.target)?.label ?? edge.target}
                {edge.kind || edge.label ? ` (${edge.kind ?? edge.label})` : ""}
              </button>
            </li>
          ))}
          {selectedOutgoing.length === 0 ? <li className="text-muted-foreground">—</li> : null}
        </ul>
      </section>
      <section>
        <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          {t(locale, "architecture.incoming")}
        </p>
        <ul className="space-y-1.5 text-[11.5px]">
          {selectedIncoming.map((edge) => (
            <li key={edge.id}>
              <button
                type="button"
                className="text-left text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                onClick={() => setSelectedNode(edge.source)}
              >
                {nodeById.get(edge.source)?.label ?? edge.source} →
                {edge.kind || edge.label ? ` (${edge.kind ?? edge.label})` : ""}
              </button>
            </li>
          ))}
          {selectedIncoming.length === 0 ? <li className="text-muted-foreground">—</li> : null}
        </ul>
      </section>
    </div>
  ) : undefined

  const listGroups = columns.filter((column) => column.nodes.length > 0)

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4">
      <SectionCard
        className="flex min-h-[460px] min-w-0 flex-1 flex-col overflow-hidden"
        contentClassName="flex min-h-0 flex-1 flex-col"
        title={t(locale, "pipelines.title")}
      >
        <div className="-mx-5 -mt-4 shrink-0 space-y-3 border-b border-border px-5 pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>
                  {routes.length} {t(locale, "pipelines.routes").toLowerCase()}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {graphNodes.length} {t(locale, "architecture.nodes").toLowerCase()}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {ecosystemPlugins.length} {t(locale, "pipelines.plugins").toLowerCase()}
                </span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-[280px] flex-1">
              <FilterToolbar
                label={t(locale, "pipelines.filter")}
                filters={[
                  ...(moduleFilter.trim()
                    ? [{id: "module", label: t(locale, "pipelines.moduleFilter"), value: moduleFilter.trim()}]
                    : []),
                  ...(kindFilter ? [{id: "kind", label: t(locale, "pipelines.kindFilter"), value: kindFilter}] : []),
                ]}
                onRemove={(id) => {
                  void updateGraphFilters(id === "module" ? "" : moduleFilter, id === "kind" ? "" : kindFilter)
                }}
                onClearAll={() => {
                  void updateGraphFilters("", "")
                }}
                addFilter={{
                  label: t(locale, "pipelines.filter"),
                  align: "start",
                  fields: [
                    ...(moduleOptions.length > 0
                      ? [{id: "module", label: t(locale, "pipelines.moduleFilter"), options: moduleOptions}]
                      : []),
                    {
                      id: "kind",
                      label: t(locale, "pipelines.kindFilter"),
                      options: NODE_COLUMNS.map((kind) => ({value: kind, hint: nodeTypeCount[kind] ?? 0})),
                    },
                  ],
                  onAdd: (chip) => {
                    const value = chip.value ?? ""
                    void updateGraphFilters(
                      chip.id === "module" ? value : moduleFilter,
                      chip.id === "kind" ? value : kindFilter,
                    )
                  },
                }}
              />
            </div>
            <FilterTabs
              label={t(locale, "pipelines.graph")}
              value={view}
              onValueChange={(next) => {
                if (next === "map" || next === "isometric" || next === "list") setView(next)
              }}
              items={[
                {value: "map", label: t(locale, "graph.map")},
                {value: "isometric", label: t(locale, "graph.isometric")},
                {value: "list", label: t(locale, "graph.list")},
              ]}
            />
          </div>
          {graph?.warning ? <p className="text-xs text-warning">{graph.warning}</p> : null}
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          {view === "map" || view === "isometric" ? (
            <FlowCanvas
              key={view}
              locale={locale}
              ariaLabel={t(locale, "pipelines.graph")}
              mode={view === "isometric" ? "isometric" : "map"}
              columns={columns}
              edges={graphEdges}
              selectedId={selectedNode}
              onSelect={setSelectedNode}
              emptyLabel={t(locale, "common.none")}
              isometricHeightHint={t(locale, "graph.legendHeightConnections")}
              isometricLinesHint={t(locale, "graph.legendLinesFlow")}
              root={{
                title: t(locale, "pipelines.mapTitle"),
                subtitle: t(locale, "pipelines.mapSubtitle"),
                tone: "orange",
                icon: <IconNetwork />,
                stats: [
                  {label: t(locale, "pipelines.routes"), value: nodeTypeCount.route ?? routes.length},
                  {label: t(locale, "pipelines.steps"), value: stepCount},
                  {label: t(locale, "pipelines.events"), value: nodeTypeCount.event ?? 0},
                  {label: t(locale, "pipelines.jobs"), value: nodeTypeCount.job ?? 0},
                  {label: t(locale, "pipelines.plugins"), value: nodeTypeCount.plugin ?? ecosystemPlugins.length},
                ],
              }}
              detail={detailBody}
            />
          ) : (
            <div className="map-list-surface">
              <div className="space-y-3">
                {listGroups.map((group) => (
                  <section key={group.id} className="map-list-section">
                    <h3 className="map-list-heading">
                      <span
                        className={`flow-node-caption-dot tone-${
                          group.nodes[0] ? nodeTone(group.nodes[0].eyebrow) : "slate"
                        }`}
                        aria-hidden="true"
                      />
                      {group.label ?? group.id}
                      <span className="ml-auto font-normal tracking-normal text-muted-foreground">
                        {group.nodes.length}
                      </span>
                    </h3>
                    <div className="map-list-items">
                      {group.nodes.map((node) => (
                        <button
                          key={node.id}
                          type="button"
                          className={`map-list-item tone-${node.tone} ${selectedNode === node.id ? "is-selected" : ""}`}
                          aria-label={node.ariaLabel}
                          onClick={() => setSelectedNode(selectedNode === node.id ? null : node.id)}
                        >
                          <span className="flow-node-icon" aria-hidden="true">
                            {node.icon}
                          </span>
                          <span className="flow-node-copy">
                            <span className="flow-node-label">{node.label}</span>
                            {node.subtitle ? <span className="flow-node-subtitle">{node.subtitle}</span> : null}
                          </span>
                          <span className={`flow-node-status status-${node.status ?? "ok"}`} aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  </section>
                ))}
                {listGroups.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border-strong px-4 py-3 text-center text-xs text-muted-foreground">
                    {t(locale, "common.none")}
                  </p>
                ) : null}
                {selectedNodeData ? <aside className="map-list-section max-w-md">{detailBody}</aside> : null}
              </div>
            </div>
          )}
        </div>
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                <GitBranch className="size-3.5" aria-hidden="true" />
              </span>
              {t(locale, "pipelines.routes")}
            </span>
          }
          actions={<StatusBadge variant="neutral">{routes.length}</StatusBadge>}
          contentClassName="space-y-4"
        >
          {routes.length === 0 ? (
            <EmptyState title={t(locale, "common.none")} description={t(locale, "pipelines.routes")} />
          ) : (
            <ul className="space-y-2">
              {routes.map((route) => (
                <li
                  key={route.routeId}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-secondary/30 px-3 py-2.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge variant="info" className="font-mono">
                        {route.routeId}
                      </StatusBadge>
                      <span className="text-xs font-medium text-foreground">
                        — {route.controller}.{route.handler}
                      </span>
                      {route.origin ? <StatusBadge variant="neutral">{route.origin}</StatusBadge> : null}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {[...(route.middleware ?? []), ...(route.guards ?? []), ...(route.validation ?? [])]
                        .map((step) => step.name)
                        .join(" → ")}
                    </p>
                  </div>
                  <Button variant="link" size="sm" onClick={() => void openTimeline(route.routeId)}>
                    {t(locale, "pipelines.timeline")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {timeline ? (
            <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-4">
              <h3 className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Clock className="size-3.5 text-primary-soft" aria-hidden="true" />
                {t(locale, "pipelines.timeline")} — <span className="font-mono">{timeline.routeId}</span>
              </h3>
              <ol className="space-y-2.5">
                {timeline.timeline.map((step) => {
                  const duration = step.durationMs ?? 0
                  const max = Math.max(1, ...timeline.timeline.map((entry) => entry.durationMs ?? 0))
                  return (
                    <li
                      key={`${step.kind}:${step.name}:${step.durationMs ?? 0}:${step.status ?? ""}`}
                      className="text-xs"
                    >
                      <div className="flex justify-between gap-2">
                        <span>
                          <span className="font-mono">{step.kind}</span> · {step.name}
                          {step.status ? ` [${step.status}]` : ""}
                        </span>
                        <span className="text-[11px] text-muted-foreground">{duration}ms</span>
                      </div>
                      <ResourceProgress
                        className="mt-1.5"
                        label={step.name}
                        value={Math.max(4, Math.round((duration / max) * 100))}
                        max={100}
                        valueLabel={`${duration}ms`}
                      />
                    </li>
                  )
                })}
              </ol>
            </div>
          ) : null}
        </SectionCard>

        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                <Zap className="size-3.5" aria-hidden="true" />
              </span>
              {t(locale, "pipelines.diff")}
            </span>
          }
          actions={
            <Button type="button" variant="outline" size="sm" onClick={() => void captureBaseline()}>
              {t(locale, "pipelines.snapshot")}
            </Button>
          }
          contentClassName="space-y-4"
        >
          {message ? <p className="text-xs text-success">{message}</p> : null}
          {diff ? (
            <>
              <p className="text-[11px] text-muted-foreground">
                {t(locale, "pipelines.baseline")}: {diff.baselineAt} → {diff.currentAt}
              </p>
              <p
                className={
                  diff.breaking ? "text-xs font-semibold text-destructive" : "text-xs font-semibold text-success"
                }
              >
                {diff.breaking ? t(locale, "pipelines.breaking") : t(locale, "pipelines.noDiff")}
              </p>
              <div className="grid gap-2 md:grid-cols-2">
                {(
                  [
                    ["pipelines.routes", diff.routes],
                    ["pipelines.plugins", diff.plugins],
                    ["pipelines.resources", diff.resources],
                    ["pipelines.hooks", diff.hooks],
                    ["pipelines.queues", diff.queues],
                  ] as const
                ).map(([labelKey, section]) => (
                  <div key={labelKey} className="rounded-lg border border-border bg-secondary/30 p-3 text-xs">
                    <h3 className="mb-1 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                      {t(locale, labelKey)}
                    </h3>
                    <p className="text-muted-foreground">
                      <span className="text-success">+</span>{" "}
                      {section.added.length > 0 ? section.added.join(", ") : "—"} ·{" "}
                      <span className="text-destructive">−</span>{" "}
                      {section.removed.length > 0 ? section.removed.join(", ") : "—"}
                    </p>
                  </div>
                ))}
              </div>
              {diff.contracts.length > 0 ? (
                <div className="space-y-2">
                  <h3 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                    {t(locale, "pipelines.contracts")}
                  </h3>
                  <ul className="space-y-1.5">
                    {diff.contracts.map((contract) => (
                      <li
                        key={`${contract.routeId}-${contract.direction ?? "schema"}`}
                        className="rounded-lg border border-border bg-secondary/30 px-3 py-2 text-[11.5px] text-muted-foreground"
                      >
                        <span className="font-mono text-foreground">{contract.routeId}</span>
                        {contract.direction ? ` (${contract.direction})` : ""} —{" "}
                        {contract.breaking ? t(locale, "pipelines.breaking") : t(locale, "pipelines.changes")}
                        {contract.changes.length > 0
                          ? `: ${contract.changes
                              .map((change) => `${change.kind} ${change.path}${change.breaking ? "!" : ""}`)
                              .join(", ")}`
                          : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : (
            <EmptyState title={t(locale, "common.none")} description={t(locale, "pipelines.diff")} />
          )}
        </SectionCard>
      </div>

      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
              <Layers className="size-3.5" aria-hidden="true" />
            </span>
            {t(locale, "pipelines.ecosystem")}
          </span>
        }
        actions={
          <StatusBadge variant="neutral">
            {ecosystemPlugins.length + ecosystemHooks.length + ecosystemEvents.length + ecosystemQueues.length}
          </StatusBadge>
        }
      >
        <div className="grid gap-3 text-xs md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg border border-border bg-secondary/30 p-4">
            <h3 className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
              {t(locale, "pipelines.plugins")}
            </h3>
            <p className="text-muted-foreground">
              {ecosystemPlugins.length > 0
                ? ecosystemPlugins
                    .map((plugin: any) => (typeof plugin === "string" ? plugin : (plugin.name ?? plugin.id)))
                    .join(", ")
                : "—"}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-secondary/30 p-4">
            <h3 className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
              {t(locale, "pipelines.hooks")}
            </h3>
            <p className="text-muted-foreground">{ecosystemHooks.length > 0 ? ecosystemHooks.join(", ") : "—"}</p>
          </div>
          <div className="rounded-lg border border-border bg-secondary/30 p-4">
            <h3 className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
              {t(locale, "pipelines.events")}
            </h3>
            <p className="text-muted-foreground">{ecosystemEvents.length > 0 ? ecosystemEvents.join(", ") : "—"}</p>
          </div>
          <div className="rounded-lg border border-border bg-secondary/30 p-4">
            <h3 className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
              {t(locale, "pipelines.queues")}
            </h3>
            <p className="text-muted-foreground">{ecosystemQueues.length > 0 ? ecosystemQueues.join(", ") : "—"}</p>
          </div>
        </div>
      </SectionCard>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </section>
  )
}
