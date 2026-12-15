import {ArrowRight, Download, Network} from "lucide-react"
import {useEffect, useMemo, useState} from "react"
import {apiDownload, apiGet} from "../../api/client.ts"
import {FilterToolbar, type TreeNode, TreeView} from "../../components/arc/index.ts"
import {DetailSheet} from "../../components/detail-sheet.tsx"
import {
  FlowCanvas,
  type FlowColumnModel,
  type FlowNodeLayerModel,
  type FlowNodeModel,
  type FlowTone,
} from "../../components/flow-canvas.tsx"
import {
  IconBot,
  IconDatabase,
  IconFile,
  IconGitBranch,
  IconGlobe,
  IconHub,
  IconLayers,
  IconNetwork,
  IconShield,
  IconSparkles,
  IconTerminal,
  IconZap,
} from "../../components/icons.tsx"
import {FilterTabs, JsonViewer, SearchField, SectionCard, StatusBadge} from "../../components/overtrue/index.ts"
import {Alert, AlertDescription, Button, Checkbox, Label} from "../../components/ui/index.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface ArchitectureNode {
  id: string
  kind: string
  layer: string
  label: string
  name?: string
  file?: string
  origin?: string
  package?: string
  metadata?: Record<string, unknown>
}

interface ArchitectureMethodParameter {
  name: string
  type?: string
  optional?: boolean
  rest?: boolean
  defaultValue?: string
  decorators?: string[]
}

interface ArchitectureMethod {
  name: string
  visibility?: string
  static?: boolean
  async?: boolean
  abstract?: boolean
  override?: boolean
  accessor?: string
  optional?: boolean
  decorators?: string[]
  parameters?: ArchitectureMethodParameter[]
  returnType?: string
  line?: number
}

interface ArchitectureEdge {
  id: string
  source: string
  target: string
  kind: string
  label?: string
}

interface ArchitectureGraph {
  title: string
  source: string
  generatedAt: string
  project?: {name?: string; version?: string; rootDir?: string}
  stats: {
    nodes: number
    edges: number
    artifacts: number
    filesScanned: number
    injectionBindings: number
    byLayer: Record<string, number>
    byKind?: Record<string, number>
  }
  nodes: ArchitectureNode[]
  edges: ArchitectureEdge[]
  boundaries?: Array<{id: string; label: string; kind: string; contains: string[]}>
  warnings: string[]
}

const LAYERS = ["entry", "application", "domain", "messaging", "infrastructure", "module", "binding", "external"]
const LAYER_LABELS: Record<string, string> = {
  entry: "Entry",
  application: "Application",
  domain: "Domain",
  messaging: "Messaging",
  infrastructure: "Infrastructure",
  module: "Modules",
  binding: "Bindings",
  external: "External",
}

const ARTIFACT_ORDER = [
  "route",
  "controller",
  "socket",
  "mcp",
  "middleware",
  "guard",
  "hook",
  "handler",
  "service",
  "plugin",
  "agent",
  "resource",
  "entity",
  "command",
  "query",
  "event",
  "subscriber",
  "queue",
  "processor",
  "scheduler",
  "repository",
  "adapter",
  "module",
  "kit",
  "bridge",
  "external",
]
const ARTIFACT_LABELS: Record<string, string> = {
  route: "Routes",
  controller: "Controllers",
  socket: "Sockets",
  mcp: "MCP",
  middleware: "Middleware",
  guard: "Guards",
  hook: "Hooks",
  handler: "Handlers",
  service: "Services",
  plugin: "Plugins",
  agent: "Agents",
  resource: "Resources",
  entity: "Entities",
  command: "Commands",
  query: "Queries",
  event: "Events",
  subscriber: "Subscribers",
  queue: "Queues",
  processor: "Processors",
  scheduler: "Schedulers",
  repository: "Repositories",
  adapter: "Adapters",
  module: "Modules",
  kit: "Kits",
  bridge: "Bridges",
  external: "External",
}

const KIND_TONES: Record<string, FlowTone> = {
  route: "orange",
  controller: "blue",
  socket: "cyan",
  mcp: "cyan",
  service: "green",
  plugin: "green",
  middleware: "cyan",
  hook: "violet",
  guard: "rose",
  handler: "blue",
  agent: "green",
  resource: "amber",
  entity: "orange",
  command: "amber",
  query: "amber",
  event: "rose",
  subscriber: "amber",
  queue: "amber",
  processor: "amber",
  scheduler: "amber",
  repository: "violet",
  adapter: "violet",
  module: "green",
  kit: "green",
  bridge: "cyan",
  external: "slate",
}

function nodeTone(kind: string): FlowTone {
  return KIND_TONES[kind] ?? "slate"
}

function nodeIcon(kind: string) {
  switch (kind) {
    case "route":
      return <IconGitBranch />
    case "controller":
    case "socket":
      return <IconNetwork />
    case "service":
    case "plugin":
      return <IconSparkles />
    case "repository":
    case "adapter":
      return <IconDatabase />
    case "guard":
      return <IconShield />
    case "event":
    case "subscriber":
    case "queue":
    case "processor":
    case "scheduler":
    case "command":
    case "query":
      return <IconZap />
    case "bridge":
      return <IconHub />
    case "external":
      return <IconGlobe />
    case "agent":
      return <IconBot />
    case "mcp":
      return <IconTerminal />
    case "entity":
    case "resource":
    case "module":
    case "kit":
      return <IconLayers />
    default:
      return <IconFile />
  }
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : []
}

function methodList(metadata: Record<string, unknown> | undefined): ArchitectureMethod[] {
  if (!metadata) return []
  if (Array.isArray(metadata.methodDetails)) {
    const methods: ArchitectureMethod[] = []
    for (const entry of metadata.methodDetails) {
      if (!entry || typeof entry !== "object") continue
      const record = entry as Record<string, unknown>
      if (typeof record.name !== "string" || !record.name) continue
      const parameters: ArchitectureMethodParameter[] = []
      if (Array.isArray(record.parameters)) {
        for (const raw of record.parameters) {
          if (!raw || typeof raw !== "object") continue
          const parameter = raw as Record<string, unknown>
          if (typeof parameter.name !== "string" || !parameter.name) continue
          parameters.push({
            name: parameter.name,
            ...(typeof parameter.type === "string" ? {type: parameter.type} : {}),
            ...(parameter.optional === true ? {optional: true} : {}),
            ...(parameter.rest === true ? {rest: true} : {}),
            ...(typeof parameter.defaultValue === "string" ? {defaultValue: parameter.defaultValue} : {}),
            ...(Array.isArray(parameter.decorators) ? {decorators: stringList(parameter.decorators)} : {}),
          })
        }
      }
      methods.push({
        name: record.name,
        ...(typeof record.visibility === "string" ? {visibility: record.visibility} : {}),
        ...(record.static === true ? {static: true} : {}),
        ...(record.async === true ? {async: true} : {}),
        ...(record.abstract === true ? {abstract: true} : {}),
        ...(record.override === true ? {override: true} : {}),
        ...(typeof record.accessor === "string" ? {accessor: record.accessor} : {}),
        ...(record.optional === true ? {optional: true} : {}),
        ...(Array.isArray(record.decorators) ? {decorators: stringList(record.decorators)} : {}),
        parameters,
        ...(typeof record.returnType === "string" ? {returnType: record.returnType} : {}),
        ...(typeof record.line === "number" ? {line: record.line} : {}),
      })
    }
    return methods
  }
  return stringList(metadata.methods).map((name) => ({name, parameters: []}))
}

function formatMethodParameter(parameter: ArchitectureMethodParameter): string {
  const decorators = (parameter.decorators ?? []).map((decorator) => `@${decorator}`).join(" ")
  const signature = `${parameter.rest ? "..." : ""}${parameter.name}${parameter.optional ? "?" : ""}${
    parameter.type ? `: ${parameter.type}` : ""
  }${parameter.defaultValue !== undefined ? ` = ${parameter.defaultValue}` : ""}`
  return decorators ? `${decorators} ${signature}` : signature
}

function formatMethodSignature(method: ArchitectureMethod): string {
  const prefix = `${method.accessor ? `${method.accessor} ` : ""}${method.name}${method.optional ? "?" : ""}`
  const parameters = (method.parameters ?? []).map(formatMethodParameter).join(", ")
  return `${prefix}(${parameters})${method.returnType ? `: ${method.returnType}` : ""}`
}

function methodLayerModels(node: ArchitectureNode): FlowNodeLayerModel[] {
  return methodList(node.metadata).map((method, index) => {
    const flags = [
      method.static ? "static" : null,
      method.async ? "async" : null,
      method.abstract ? "abstract" : null,
      method.override ? "override" : null,
    ].filter((flag): flag is string => Boolean(flag))
    return {
      id: `${method.name}:${method.line ?? index}:${index}`,
      name: method.name,
      signature: formatMethodSignature(method),
      ...(method.visibility ? {visibility: method.visibility} : {}),
      ...(method.decorators && method.decorators.length > 0 ? {decorators: method.decorators} : {}),
      ...(method.parameters && method.parameters.length > 0
        ? {parameters: method.parameters.map(formatMethodParameter)}
        : {}),
      ...(flags.length > 0 ? {flags} : {}),
      ...(method.line !== undefined ? {line: method.line} : {}),
    }
  })
}

function nodeSubtitle(node: ArchitectureNode): string {
  const metadata = node.metadata ?? {}
  if (node.kind === "route") {
    const controller = typeof metadata.controller === "string" ? metadata.controller : undefined
    const handler = typeof metadata.handler === "string" ? metadata.handler : undefined
    const target = controller && handler ? `${controller}.${handler}` : (handler ?? controller)
    if (target) return target
  }
  if (node.kind === "controller") {
    const routeCount = Array.isArray(metadata.routes) ? metadata.routes.length : 0
    if (routeCount > 0) {
      return `${routeCount} route${routeCount > 1 ? "s" : ""} · ${node.file ?? node.layer}`
    }
  }
  const guards = stringList(metadata.guards)
  const parts: string[] = []
  if (guards.length > 0) parts.push(`guards: ${guards.join(", ")}`)
  if (typeof metadata.description === "string" && metadata.description) {
    parts.push(metadata.description)
  } else if (typeof metadata.decoratorName === "string" && metadata.decoratorName) {
    parts.push(metadata.decoratorName)
  }
  if (typeof metadata.model === "string" && metadata.model) parts.push(metadata.model)
  if (typeof metadata.version === "string" && metadata.version) parts.push(`v${metadata.version}`)
  if (parts.length > 0) return parts.join(" · ")
  if (node.file) return node.file
  if (node.package) return node.package
  if (node.origin) return node.origin
  return node.layer
}

function nodeAriaLabel(node: ArchitectureNode): string {
  return `${node.label}, ${node.kind}`
}

function nodeSearchText(node: ArchitectureNode): string {
  return [
    node.id,
    node.name ?? "",
    node.label,
    node.kind,
    node.layer,
    node.file ?? "",
    node.origin ?? "",
    node.package ?? "",
    JSON.stringify(node.metadata ?? {}),
  ].join("\n")
}

interface TreeDirectory {
  folders: Map<string, TreeDirectory>
  files: Map<string, string>
}

function normaliseFilePath(file: string, rootDir?: string): string {
  const normalised = file.replace(/\\/g, "/")
  if (rootDir) {
    const root = rootDir.replace(/\\/g, "/").replace(/\/+$/, "")
    if (root && normalised.startsWith(`${root}/`)) return normalised.slice(root.length + 1)
    if (root && normalised === root) return normalised.split("/").pop() ?? normalised
  }
  return normalised.replace(/^\/+/, "")
}

function buildFileTree(
  nodes: ArchitectureNode[],
  rootDir?: string,
): {tree: TreeNode[]; byFile: Map<string, ArchitectureNode[]>} {
  const root: TreeDirectory = {folders: new Map(), files: new Map()}
  const byFile = new Map<string, ArchitectureNode[]>()
  for (const node of nodes) {
    if (!node.file) continue
    const relative = normaliseFilePath(node.file, rootDir)
    const segments = relative.split("/").filter(Boolean)
    if (segments.length === 0) continue
    let directory = root
    for (const segment of segments.slice(0, -1)) {
      let child = directory.folders.get(segment)
      if (!child) {
        child = {folders: new Map(), files: new Map()}
        directory.folders.set(segment, child)
      }
      directory = child
    }
    const filename = segments[segments.length - 1]
    if (!filename) continue
    directory.files.set(filename, relative)
    const list = byFile.get(relative) ?? []
    list.push(node)
    byFile.set(relative, list)
  }

  const convert = (directory: TreeDirectory, base: string): TreeNode[] => {
    const folders = [...directory.folders.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map<TreeNode>(([name, child]) => {
        const path = base ? `${base}/${name}` : name
        return {id: `folder:${path}`, label: name, children: convert(child, path)}
      })
    const files = [...directory.files.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map<TreeNode>(([name, path]) => ({id: `file:${path}`, label: name}))
    return [...folders, ...files]
  }

  return {tree: convert(root, ""), byFile}
}

function folderIds(nodes: TreeNode[]): string[] {
  return nodes.flatMap((node) => (node.children?.length ? [node.id, ...folderIds(node.children)] : []))
}

export function ArchitectureView({locale}: {locale: StudioLocale}) {
  const [graph, setGraph] = useState<ArchitectureGraph | null>(null)
  const [layer, setLayer] = useState("all")
  const [kind, setKind] = useState("all")
  const [query, setQuery] = useState("")
  const [showConnected, setShowConnected] = useState(false)
  const [view, setView] = useState<"map" | "isometric" | "list" | "files">("map")
  const [selected, setSelected] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    apiGet<ArchitectureGraph>("/architecture/map")
      .then((data) => setGraph(data))
      .catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)))
  }, [])

  const visibleNodes = useMemo(() => {
    if (!graph) return []
    const baseNodes = graph.nodes.filter((node) => {
      if (layer !== "all" && node.layer !== layer) return false
      if (kind !== "all" && node.kind !== kind) return false
      return true
    })
    const needle = query.trim()
    if (!needle) return baseNodes
    const matches = baseNodes.filter((node) => nodeSearchText(node).includes(needle))
    if (!showConnected || matches.length === 0) return matches

    const baseIds = new Set(baseNodes.map((node) => node.id))
    const adjacency = new Map<string, string[]>()
    for (const edge of graph.edges ?? []) {
      if (!baseIds.has(edge.source) || !baseIds.has(edge.target)) continue
      const sourceEdges = adjacency.get(edge.source)
      if (sourceEdges) sourceEdges.push(edge.target)
      else adjacency.set(edge.source, [edge.target])
      const targetEdges = adjacency.get(edge.target)
      if (targetEdges) targetEdges.push(edge.source)
      else adjacency.set(edge.target, [edge.source])
    }
    const connected = new Set(matches.map((node) => node.id))
    const queue = [...connected]
    for (let index = 0; index < queue.length; index += 1) {
      const current = queue[index]
      if (!current) continue
      for (const related of adjacency.get(current) ?? []) {
        if (connected.has(related)) continue
        connected.add(related)
        queue.push(related)
      }
    }
    return baseNodes.filter((node) => connected.has(node.id))
  }, [graph, layer, kind, query, showConnected])

  const nodeById = useMemo(() => new Map((graph?.nodes ?? []).map((node) => [node.id, node])), [graph])
  const {tree: fileTree, byFile: nodesByFile} = useMemo(
    () => buildFileTree(graph?.nodes ?? [], graph?.project?.rootDir),
    [graph],
  )
  const selectedFileNodes = selectedFile ? (nodesByFile.get(selectedFile) ?? []) : []
  const selectedNode = selected ? (nodeById.get(selected) ?? null) : null
  const selectedOutgoing = selectedNode ? (graph?.edges ?? []).filter((edge) => edge.source === selectedNode.id) : []
  const selectedIncoming = selectedNode ? (graph?.edges ?? []).filter((edge) => edge.target === selectedNode.id) : []

  const layerOrder = useMemo(() => {
    const extra = new Set<string>()
    for (const node of graph?.nodes ?? []) if (!LAYERS.includes(node.layer)) extra.add(node.layer)
    return [...LAYERS, ...extra]
  }, [graph])

  const artifactOrder = useMemo(() => {
    const extra = new Set<string>()
    for (const node of graph?.nodes ?? []) if (!ARTIFACT_ORDER.includes(node.kind)) extra.add(node.kind)
    return [...ARTIFACT_ORDER, ...extra]
  }, [graph])

  const columns = useMemo<FlowColumnModel[]>(() => {
    const groups = new Map<string, ArchitectureNode[]>()
    for (const name of artifactOrder) groups.set(name, [])
    for (const node of visibleNodes) {
      const list = groups.get(node.kind)
      if (list) list.push(node)
      else groups.set(node.kind, [node])
    }
    return artifactOrder
      .filter((name) => (groups.get(name) ?? []).length > 0)
      .map((name) => ({
        id: name,
        label: ARTIFACT_LABELS[name] ?? name,
        nodes: (groups.get(name) ?? []).map<FlowNodeModel>((node) => {
          const layers = methodLayerModels(node)
          return {
            id: node.id,
            label: node.label,
            eyebrow: node.kind,
            subtitle: nodeSubtitle(node),
            tone: nodeTone(node.kind),
            status: node.metadata?.deprecated ? "warn" : node.kind === "external" ? "idle" : "ok",
            ariaLabel: nodeAriaLabel(node),
            icon: nodeIcon(node.kind),
            ...(layers.length > 0 ? {layers} : {}),
          }
        }),
      }))
  }, [artifactOrder, visibleNodes])

  const visibleIds = useMemo(() => new Set(visibleNodes.map((node) => node.id)), [visibleNodes])
  const visibleEdges = useMemo(
    () =>
      (graph?.edges ?? [])
        .filter((edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target))
        .map((edge) => ({...edge})),
    [graph, visibleIds],
  )

  const kindCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const node of graph?.nodes ?? []) counts[node.kind] = (counts[node.kind] ?? 0) + 1
    return counts
  }, [graph])

  const layerCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const node of graph?.nodes ?? []) counts[node.layer] = (counts[node.layer] ?? 0) + 1
    return counts
  }, [graph])

  async function download() {
    setBusy(true)
    setError(null)
    try {
      const blob = await apiDownload("/architecture/export?format=html")
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = "architecture-map.html"
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
    }
  }

  if (!graph) {
    return (
      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
              <Network className="size-3.5" aria-hidden="true" />
            </span>
            {t(locale, "architecture.title")}
          </span>
        }
      >
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : (
          <p className="text-xs text-muted-foreground">{t(locale, "common.loading")}</p>
        )}
      </SectionCard>
    )
  }

  const projectTitle = graph.project?.name?.trim() || t(locale, "architecture.rootTitle")
  const projectSubtitle = graph.project?.version
    ? `${t(locale, "architecture.rootSubtitle")} · v${graph.project.version}`
    : t(locale, "architecture.rootSubtitle")

  const detailBody = selectedNode ? (
    <div className="space-y-4">
      {selectedNode.file ? (
        <p className="break-all font-mono text-[10.5px] text-foreground/80">{selectedNode.file}</p>
      ) : null}

      {methodList(selectedNode.metadata).length > 0 ? (
        <section className="space-y-2" aria-label={t(locale, "architecture.methods")}>
          <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
            {t(locale, "architecture.methods")}
            <span className="rounded-full border border-border px-1.5 text-[10px] tabular-nums">
              {methodList(selectedNode.metadata).length}
            </span>
          </p>
          <ul className="space-y-1.5">
            {methodList(selectedNode.metadata).map((method, index) => (
              <li
                key={`${method.name}:${method.line ?? index}`}
                className="rounded-lg border border-border bg-secondary/30 px-2.5 py-2"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {method.visibility ? (
                    <StatusBadge variant="neutral" className="px-1.5 py-0 text-[10px]">
                      {method.visibility}
                    </StatusBadge>
                  ) : null}
                  {method.accessor ? (
                    <span className="text-[10px] text-muted-foreground">{method.accessor}</span>
                  ) : null}
                  {method.static ? <span className="text-[10px] text-muted-foreground">static</span> : null}
                  {method.async ? <span className="text-[10px] text-muted-foreground">async</span> : null}
                  {method.abstract ? <span className="text-[10px] text-muted-foreground">abstract</span> : null}
                  {method.override ? <span className="text-[10px] text-muted-foreground">override</span> : null}
                  {method.line !== undefined ? (
                    <span className="ml-auto font-mono text-[10px] text-muted-foreground">:{method.line}</span>
                  ) : null}
                </div>
                {method.decorators && method.decorators.length > 0 ? (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {method.decorators.map((decorator) => (
                      <span
                        key={decorator}
                        className="rounded border border-border px-1 font-mono text-[10px] text-primary-soft"
                      >
                        @{decorator}
                      </span>
                    ))}
                  </div>
                ) : null}
                <code className="mt-1 block break-all font-mono text-[11px] text-foreground">
                  {formatMethodSignature(method)}
                </code>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {selectedNode.metadata && Object.keys(selectedNode.metadata).length > 0 ? (
        <section className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
            {t(locale, "graph.metadata")}
          </p>
          <JsonViewer
            data={selectedNode.metadata}
            rootName="metadata"
            defaultExpandDepth={2}
            maxHeight={220}
            title={t(locale, "graph.metadata")}
            renderValue={(value) => (typeof value === "string" ? JSON.stringify(value) : undefined)}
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
                className="inline-flex cursor-pointer items-center gap-1.5 text-left text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                onClick={() => setSelected(edge.target)}
              >
                <ArrowRight className="size-3 shrink-0" />
                {edge.kind} → {nodeById.get(edge.target)?.label ?? edge.target}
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
                onClick={() => setSelected(edge.source)}
              >
                {nodeById.get(edge.source)?.label ?? edge.source} → {edge.kind}
              </button>
            </li>
          ))}
          {selectedIncoming.length === 0 ? <li className="text-muted-foreground">—</li> : null}
        </ul>
      </section>
    </div>
  ) : null

  const listGroups = columns.filter((column) => column.nodes.length > 0)

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4">
      <SectionCard
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
        contentClassName="flex min-h-0 flex-1 flex-col"
        title={
          <span className="inline-flex flex-wrap items-center gap-2">
            {t(locale, "architecture.title")}
            <StatusBadge variant="neutral" className="ml-1 font-normal">
              {graph.source}
            </StatusBadge>
          </span>
        }
      >
        <div className="-mx-5 -mt-4 shrink-0 space-y-3 border-b border-border px-5 pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>
                  {graph.stats.nodes} {t(locale, "architecture.nodes").toLowerCase()}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {graph.stats.edges} {t(locale, "architecture.edges").toLowerCase()}
                </span>
                <span aria-hidden="true">·</span>
                <span>{graph.title}</span>
              </p>
            </div>
            <Button type="button" onClick={download} disabled={busy} size="sm">
              <Download className="size-3.5" />
              {t(locale, "architecture.export")}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-[280px] flex-1 flex-wrap items-center gap-2">
              <SearchField
                label={t(locale, "architecture.search")}
                value={query}
                onValueChange={setQuery}
                placeholder={t(locale, "architecture.search")}
                containerClassName="min-w-[180px] flex-1"
                className="text-xs"
              />
              <div className="flex shrink-0 items-center gap-2">
                <Checkbox
                  id="architecture-show-connected"
                  checked={showConnected}
                  disabled={!query.trim()}
                  onCheckedChange={(checked) => setShowConnected(checked === true)}
                />
                <Label
                  htmlFor="architecture-show-connected"
                  className="cursor-pointer normal-case tracking-normal text-xs text-muted-foreground"
                >
                  {t(locale, "architecture.showConnected")}
                </Label>
              </div>
            </div>
            <div className="min-w-[280px] flex-1">
              <FilterToolbar
                label={t(locale, "filters.active")}
                filters={[
                  ...(query.trim()
                    ? [{id: "query", label: t(locale, "architecture.search"), value: query.trim()}]
                    : []),
                  ...(layer !== "all"
                    ? [{id: "layer", label: t(locale, "architecture.layer"), value: LAYER_LABELS[layer] ?? layer}]
                    : []),
                  ...(kind !== "all" ? [{id: "kind", label: t(locale, "graph.kind"), value: kind}] : []),
                ]}
                onRemove={(id) => {
                  if (id === "query") setQuery("")
                  if (id === "layer") setLayer("all")
                  if (id === "kind") setKind("all")
                }}
                onClearAll={() => {
                  setQuery("")
                  setLayer("all")
                  setKind("all")
                }}
                addFilter={{
                  label: t(locale, "filters.add"),
                  align: "start",
                  fields: [
                    {
                      id: "layer",
                      label: t(locale, "architecture.layer"),
                      options: layerOrder
                        .filter((name) => (layerCounts[name] ?? 0) > 0)
                        .map((name) => ({
                          value: name,
                          label: LAYER_LABELS[name] ?? name,
                          hint: layerCounts[name] ?? 0,
                        })),
                    },
                    {
                      id: "kind",
                      label: t(locale, "graph.kind"),
                      options: Object.keys(kindCounts)
                        .sort()
                        .map((name) => ({value: name, hint: kindCounts[name] ?? 0})),
                    },
                  ],
                  onAdd: (chip) => {
                    if (chip.id === "layer") {
                      const match = layerOrder.find(
                        (name) => (LAYER_LABELS[name] ?? name) === chip.value || name === chip.value,
                      )
                      setLayer(match ?? chip.value ?? "all")
                    }
                    if (chip.id === "kind") setKind(chip.value ?? "all")
                  },
                }}
              />
            </div>
            <FilterTabs
              label={t(locale, "architecture.title")}
              value={view}
              onValueChange={(next) => {
                if (next === "map" || next === "isometric" || next === "list" || next === "files") {
                  setView(next)
                }
              }}
              items={[
                {value: "map", label: t(locale, "graph.map")},
                {value: "isometric", label: t(locale, "graph.isometric")},
                {value: "list", label: t(locale, "graph.list")},
                {value: "files", label: t(locale, "architecture.filesView")},
              ]}
            />
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="map-shell m-0 flex min-h-0 flex-1 flex-col overflow-hidden border-0">
            {view === "map" || view === "isometric" ? (
              <FlowCanvas
                key={view}
                locale={locale}
                ariaLabel={t(locale, "architecture.title")}
                mode={view === "isometric" ? "isometric" : "map"}
                columns={columns}
                edges={visibleEdges}
                selectedId={selected}
                onSelect={setSelected}
                emptyLabel={t(locale, "common.none")}
                root={{
                  title: projectTitle,
                  subtitle: projectSubtitle,
                  tone: "green",
                  icon: <IconNetwork />,
                  stats: [
                    {label: t(locale, "architecture.nodes"), value: graph.stats.nodes},
                    {label: t(locale, "architecture.edges"), value: graph.stats.edges},
                    {label: t(locale, "architecture.artifacts"), value: graph.stats.artifacts},
                    {label: t(locale, "architecture.files"), value: graph.stats.filesScanned},
                    {label: t(locale, "architecture.injection"), value: graph.stats.injectionBindings},
                  ],
                }}
              />
            ) : view === "files" ? (
              <div className="grid min-h-0 flex-1 gap-4 overflow-auto p-4 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)]">
                <section className="min-w-0 space-y-2">
                  <h3 className="text-xs font-semibold text-foreground">{t(locale, "architecture.fileTree")}</h3>
                  {fileTree.length > 0 ? (
                    <TreeView
                      nodes={fileTree}
                      defaultExpandedIds={folderIds(fileTree)}
                      aria-label={t(locale, "architecture.fileTree")}
                      onSelect={(node) => {
                        if (!node.id.startsWith("file:")) return
                        const filePath = node.id.slice("file:".length)
                        setSelectedFile(filePath)
                        setSelected(null)
                      }}
                    />
                  ) : (
                    <p className="rounded-lg border border-dashed border-border-strong px-4 py-3 text-center text-xs text-muted-foreground">
                      {t(locale, "common.none")}
                    </p>
                  )}
                </section>
                <section className="min-w-0 space-y-3">
                  {selectedFile ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="break-all font-mono text-xs text-foreground">{selectedFile}</h3>
                        <StatusBadge variant="neutral">{selectedFileNodes.length}</StatusBadge>
                      </div>
                      {selectedFileNodes.length > 0 ? (
                        <ul className="space-y-2">
                          {selectedFileNodes.map((node) => (
                            <li key={node.id}>
                              <button
                                type="button"
                                aria-pressed={selected === node.id}
                                onClick={() => setSelected(node.id)}
                                className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                                  selected === node.id
                                    ? "border-primary bg-primary/8"
                                    : "border-border bg-secondary/30 hover:border-border-strong hover:bg-accent"
                                }`}
                              >
                                <span
                                  className={`flow-node-caption-dot tone-${nodeTone(node.kind)}`}
                                  aria-hidden="true"
                                />
                                <span className="min-w-0">
                                  <span className="block truncate text-xs font-medium text-foreground">
                                    {node.label}
                                  </span>
                                  <span className="block truncate text-[11px] text-muted-foreground">
                                    {node.kind} · {nodeSubtitle(node)}
                                  </span>
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">{t(locale, "architecture.selectFile")}</p>
                  )}
                </section>
              </div>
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
                            className={`map-list-item tone-${node.tone} ${selected === node.id ? "is-selected" : ""}`}
                            aria-label={node.ariaLabel}
                            onClick={() => setSelected(selected === node.id ? null : node.id)}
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
                </div>
              </div>
            )}
          </div>
        </div>
        {graph.warnings.length > 0 ? (
          <div className="shrink-0 border-t border-border px-5 py-3">
            <Alert variant="warning" className="border-0 bg-transparent p-0">
              <div className="space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-[0.08em]">{t(locale, "graph.warnings")}</p>
                <ul className="list-disc space-y-1 pl-4 text-[11px]">
                  {graph.warnings.slice(0, 5).map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            </Alert>
          </div>
        ) : null}
      </SectionCard>

      <DetailSheet
        open={selectedNode !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null)
        }}
        title={selectedNode ? selectedNode.label : t(locale, "graph.details")}
        description={
          selectedNode
            ? [selectedNode.kind, selectedNode.layer, selectedNode.origin ?? "manifest", selectedNode.package]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
      >
        {detailBody}
      </DetailSheet>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </section>
  )
}
