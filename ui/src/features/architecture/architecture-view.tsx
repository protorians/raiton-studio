import {useEffect, useMemo, useState} from "react"
import {apiDownload, apiGet} from "../../api/client.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface ArchitectureNode {
  id: string
  kind: string
  layer: string
  label: string
  file?: string
  origin?: string
  package?: string
  metadata?: Record<string, unknown>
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
  stats: {
    nodes: number
    edges: number
    artifacts: number
    filesScanned: number
    injectionBindings: number
    byLayer: Record<string, number>
  }
  nodes: ArchitectureNode[]
  edges: ArchitectureEdge[]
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

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}

export function ArchitectureView({locale}: {locale: StudioLocale}) {
  const [graph, setGraph] = useState<ArchitectureGraph | null>(null)
  const [layer, setLayer] = useState("all")
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    apiGet<ArchitectureGraph>("/architecture/map")
      .then((data) => setGraph(data))
      .catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)))
  }, [])

  const visibleNodes = useMemo(() => {
    if (!graph) return []
    const needle = query.trim().toLowerCase()
    return graph.nodes.filter((node) => {
      if (layer !== "all" && node.layer !== layer) return false
      if (!needle) return true
      return [node.label, node.kind, node.layer, node.file ?? "", node.package ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(needle)
    })
  }, [graph, layer, query])

  const layout = useMemo(() => {
    const groups = new Map<string, ArchitectureNode[]>()
    for (const name of LAYERS) groups.set(name, [])
    for (const node of visibleNodes) {
      if (!groups.has(node.layer)) groups.set(node.layer, [])
      groups.get(node.layer)!.push(node)
    }
    const activeLayers = LAYERS.filter((name) => (groups.get(name) ?? []).length > 0)
    const nodeW = 212
    const nodeH = 54
    const gapY = 16
    const startX = 28
    const startY = 92
    const colGap = 276
    const maxRows = Math.max(1, ...activeLayers.map((name) => (groups.get(name) ?? []).length))
    const width = Math.max(860, startX + activeLayers.length * colGap + 20)
    const height = Math.max(320, startY + maxRows * (nodeH + gapY) + 40)
    const positions = new Map<string, {x: number; y: number; w: number; h: number}>()
    activeLayers.forEach((name, layerIndex) => {
      ;(groups.get(name) ?? []).forEach((node, rowIndex) => {
        positions.set(node.id, {
          x: startX + layerIndex * colGap,
          y: startY + rowIndex * (nodeH + gapY),
          w: nodeW,
          h: nodeH,
        })
      })
    })
    return {width, height, activeLayers, positions}
  }, [visibleNodes])

  const visibleIds = useMemo(() => new Set(visibleNodes.map((node) => node.id)), [visibleNodes])
  const visibleEdges = useMemo(
    () => (graph?.edges ?? []).filter((edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target)),
    [graph, visibleIds],
  )
  const selectedNode = graph?.nodes.find((node) => node.id === selected) ?? null
  const selectedOutgoing = selectedNode ? (graph?.edges ?? []).filter((edge) => edge.source === selectedNode.id) : []
  const selectedIncoming = selectedNode ? (graph?.edges ?? []).filter((edge) => edge.target === selectedNode.id) : []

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
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">{t(locale, "architecture.title")}</h2>
        {error ? (
          <p role="alert" className="text-sm text-rose-600">
            {error}
          </p>
        ) : (
          <p className="text-sm text-slate-500">{t(locale, "common.loading")}</p>
        )}
      </section>
    )
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">{t(locale, "architecture.title")}</h2>
          <p className="text-xs text-slate-500">
            {graph.title} · {graph.source} · {graph.generatedAt}
          </p>
        </div>
        <button
          type="button"
          onClick={download}
          disabled={busy}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
        >
          {t(locale, "architecture.export")}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[
          ["architecture.nodes", graph.stats.nodes],
          ["architecture.edges", graph.stats.edges],
          ["architecture.artifacts", graph.stats.artifacts],
          ["architecture.files", graph.stats.filesScanned],
          ["architecture.injection", graph.stats.injectionBindings],
        ].map(([key, value]) => (
          <div key={String(key)} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <div className="text-xl font-semibold">{String(value)}</div>
            <div className="text-xs text-slate-500">{t(locale, key as any)}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-xs text-slate-500">
          {t(locale, "architecture.search")}
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-500">
          {t(locale, "architecture.layer")}
          <select
            value={layer}
            onChange={(event) => setLayer(event.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">{t(locale, "architecture.allLayers")}</option>
            {LAYERS.filter((name) => (graph.stats.byLayer[name] ?? 0) > 0).map((name) => (
              <option key={name} value={name}>
                {LAYER_LABELS[name] ?? name} ({graph.stats.byLayer[name]})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="overflow-auto rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-950">
          <svg
            role="img"
            aria-label={t(locale, "architecture.title")}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className="h-auto w-full"
            style={{minWidth: 760}}
          >
            {layout.activeLayers.map((name, layerIndex) => (
              <g key={name}>
                <rect
                  x={28 + layerIndex * 276 - 12}
                  y={36}
                  width={236}
                  height={layout.height - 56}
                  rx={12}
                  className="fill-slate-50 stroke-slate-200 dark:fill-slate-900 dark:stroke-slate-800"
                />
                <text x={28 + layerIndex * 276} y={60} className="fill-slate-500 text-[11px] font-semibold uppercase">
                  {LAYER_LABELS[name] ?? name}
                </text>
              </g>
            ))}
            {visibleEdges.map((edge) => {
              const source = layout.positions.get(edge.source)
              const target = layout.positions.get(edge.target)
              if (!source || !target) return null
              if (target.x > source.x + 10) {
                const x1 = source.x + source.w
                const y1 = source.y + source.h / 2
                const x2 = target.x
                const y2 = target.y + target.h / 2
                const mid = (x1 + x2) / 2
                return (
                  <path
                    key={edge.id}
                    d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke="currentColor"
                    className="text-slate-400"
                    strokeWidth={1.2}
                    markerEnd="url(#architecture-arrow)"
                  >
                    <title>{`${edge.source} → ${edge.target} (${edge.kind})`}</title>
                  </path>
                )
              }
              const x1 = source.x + source.w / 2
              const y1 = target.y >= source.y ? source.y + source.h : source.y
              const x2 = target.x + target.w / 2
              const y2 = target.y >= source.y ? target.y : target.y + target.h
              const bend = target.y >= source.y ? 42 : -42
              return (
                <path
                  key={edge.id}
                  d={`M ${x1} ${y1} C ${x1} ${y1 + bend}, ${x2} ${y2 - bend}, ${x2} ${y2}`}
                  fill="none"
                  stroke="currentColor"
                  className="text-amber-500"
                  strokeWidth={1.2}
                  strokeDasharray="4 3"
                  markerEnd="url(#architecture-arrow)"
                >
                  <title>{`${edge.source} → ${edge.target} (${edge.kind})`}</title>
                </path>
              )
            })}
            <defs>
              <marker
                id="architecture-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
              </marker>
            </defs>
            {visibleNodes.map((node) => {
              const position = layout.positions.get(node.id)
              if (!position) return null
              const active = selected === node.id
              return (
                // biome-ignore lint/a11y/useSemanticElements: SVG nodes need an interactive group role
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.label}, ${node.kind}`}
                  transform={`translate(${position.x},${position.y})`}
                  onClick={() => setSelected(node.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault()
                      setSelected(node.id)
                    }
                  }}
                  className="cursor-pointer"
                >
                  <title>{`${node.label} · ${node.kind}`}</title>
                  <rect
                    width={position.w}
                    height={position.h}
                    rx={10}
                    className={`fill-white stroke-slate-300 dark:fill-slate-900 ${
                      active ? "stroke-teal-600 dark:stroke-teal-400" : "dark:stroke-slate-700"
                    }`}
                    strokeWidth={active ? 2 : 1}
                  />
                  <rect x={0} y={8} width={4} height={position.h - 16} rx={2} className="fill-teal-500" />
                  <text x={14} y={19} className="fill-slate-500 text-[9px] uppercase">
                    {truncate(node.kind, 24)}
                  </text>
                  <text x={14} y={36} className="fill-slate-900 text-[12px] font-semibold dark:fill-slate-100">
                    {truncate(node.label, 26)}
                  </text>
                  <text x={14} y={48} className="fill-slate-500 text-[9px]">
                    {truncate(node.file ?? node.origin ?? node.layer, 32)}
                  </text>
                </g>
              )
            })}
          </svg>
          {visibleNodes.length === 0 ? <p className="p-4 text-sm text-slate-500">{t(locale, "common.none")}</p> : null}
        </div>
        <aside className="rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-800">
          {selectedNode ? (
            <div className="space-y-3">
              <div>
                <h3 className="font-semibold">{selectedNode.label}</h3>
                <p className="text-xs text-slate-500">
                  {selectedNode.kind} · {selectedNode.layer} · {selectedNode.origin ?? "manifest"}
                </p>
                {selectedNode.file ? <p className="mt-1 font-mono text-[11px]">{selectedNode.file}</p> : null}
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">{t(locale, "architecture.outgoing")}</p>
                <ul className="mt-1 space-y-1 text-xs">
                  {selectedOutgoing.map((edge) => (
                    <li key={edge.id}>
                      <button type="button" className="underline" onClick={() => setSelected(edge.target)}>
                        {edge.kind} → {graph.nodes.find((node) => node.id === edge.target)?.label ?? edge.target}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">{t(locale, "architecture.incoming")}</p>
                <ul className="mt-1 space-y-1 text-xs">
                  {selectedIncoming.map((edge) => (
                    <li key={edge.id}>
                      <button type="button" className="underline" onClick={() => setSelected(edge.source)}>
                        {graph.nodes.find((node) => node.id === edge.source)?.label ?? edge.source} → {edge.kind}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              {selectedNode.metadata ? (
                <pre className="max-h-48 overflow-auto rounded-md bg-slate-50 p-2 text-[11px] dark:bg-slate-900">
                  {JSON.stringify(selectedNode.metadata, null, 2)}
                </pre>
              ) : null}
            </div>
          ) : (
            <p className="text-slate-500">{t(locale, "architecture.instructions")}</p>
          )}
          {graph.warnings.length > 0 ? (
            <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-amber-600">
              {graph.warnings.slice(0, 5).map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}
        </aside>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      ) : null}
    </section>
  )
}
