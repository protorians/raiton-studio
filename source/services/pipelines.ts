import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import {STUDIO_EVENTS} from "../events.ts"
import {
  type ContractDiff,
  type ManifestDiff,
  type PipelineStep,
  type RoutePipeline,
  STUDIO_SCOPES,
  type StudioPrincipal,
} from "../types.ts"
import type {AuditService} from "./audit.ts"
import {hasScope} from "./auth.ts"
import {diffContracts} from "./contract-diff.ts"

export interface PipelineSource {
  pipelines: RoutePipeline[]
}

export type PipelineGraphNodeType =
  | "route"
  | "controller"
  | "middleware"
  | "guard"
  | "validation"
  | "cache"
  | "handler"
  | "event"
  | "job"
  | "plugin"
  | "hook"
  | "queue"
  | "module"
  | "resource"

export interface GraphNode {
  id: string
  type: PipelineGraphNodeType
  label: string
  module?: string
  origin?: string
  metadata?: Record<string, unknown>
}

export interface GraphEdge {
  id: string
  source: string
  target: string
  label?: string
  kind?: "chain" | "triggers" | "owns" | "exposes"
}

export interface PipelineGraphStats {
  nodes: number
  edges: number
  routes: number
  byType: Record<string, number>
}

export interface PipelineGraph {
  nodes: GraphNode[]
  edges: GraphEdge[]
  stats?: PipelineGraphStats
  truncated?: boolean
  warning?: string
}

export interface RouteTimelineStep {
  name: string
  kind: string
  durationMs?: number
  status?: string
}

const MAX_GRAPH_NODES = 2_000

interface RouteContractPair {
  input?: unknown
  output?: unknown
}

interface ManifestBaseline {
  manifest: Record<string, any>
  contracts: Record<string, RouteContractPair>
  routeIds: string[]
  capturedAt: string
}

function routeKey(entry: Record<string, any>): string | null {
  const explicit = entry.routeId ?? entry.id ?? entry.route
  if (typeof explicit === "string" && explicit.trim()) return explicit.trim()
  if (typeof entry.method === "string" && typeof entry.path === "string") {
    return `${entry.method.toUpperCase()} ${entry.path}`
  }
  return null
}

function extractRouteContracts(
  manifest: Record<string, any>,
  pipelines: RoutePipeline[],
): Record<string, RouteContractPair> {
  const contracts: Record<string, RouteContractPair> = {}
  const ensure = (routeId: string): RouteContractPair => {
    contracts[routeId] = contracts[routeId] ?? {}
    return contracts[routeId]!
  }
  for (const pipeline of pipelines) {
    if (pipeline.inputSchema !== undefined || pipeline.outputSchema !== undefined) {
      const pair = ensure(pipeline.routeId)
      if (pipeline.inputSchema !== undefined) pair.input = pipeline.inputSchema
      if (pipeline.outputSchema !== undefined) pair.output = pipeline.outputSchema
    }
  }
  for (const route of Array.isArray(manifest.routes) ? manifest.routes : []) {
    if (!route || typeof route !== "object") continue
    const key = routeKey(route)
    if (!key) continue
    const input = route.inputSchema ?? route.input ?? route.requestSchema ?? route.request?.schema
    const output = route.outputSchema ?? route.output ?? route.responseSchema ?? route.response?.schema
    if (input !== undefined || output !== undefined) {
      const pair = ensure(key)
      if (input !== undefined) pair.input = input
      if (output !== undefined) pair.output = output
    }
  }
  const rawContracts = manifest.contracts
  const contractEntries: Array<[string, any]> = Array.isArray(rawContracts)
    ? rawContracts
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) => [String(routeKey(entry) ?? ""), entry] as [string, any])
        .filter(([key]) => Boolean(key))
    : rawContracts && typeof rawContracts === "object"
      ? Object.entries(rawContracts as Record<string, any>)
      : []
  for (const [key, value] of contractEntries) {
    if (!value || typeof value !== "object") continue
    const record = value as Record<string, any>
    const input = record.input ?? record.inputSchema
    const output = record.output ?? record.outputSchema
    if (input !== undefined || output !== undefined) {
      const pair = ensure(key)
      if (input !== undefined) pair.input = input
      if (output !== undefined) pair.output = output
    } else if (key && record.type && record.properties) {
      // A contracts map keyed by route id holding a bare input schema.
      ensure(key).input = value
    }
  }
  return contracts
}

function routeIds(manifest: Record<string, any>, pipelines: RoutePipeline[]): string[] {
  const ids = new Set<string>(pipelines.map((pipeline) => pipeline.routeId))
  for (const route of Array.isArray(manifest.routes) ? manifest.routes : []) {
    if (!route || typeof route !== "object") continue
    const key = routeKey(route)
    if (key) ids.add(key)
  }
  return [...ids].sort()
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.map((entry) => String(entry ?? "")).filter(Boolean))].sort()
}

function pluginNames(manifest: Record<string, any>): string[] {
  const values = Array.isArray(manifest.plugins) ? manifest.plugins : []
  return [
    ...new Set(
      values
        .map((plugin: any) => (typeof plugin === "string" ? plugin : String(plugin?.name ?? plugin?.id ?? "")))
        .filter(Boolean),
    ),
  ].sort()
}

function resourceIds(manifest: Record<string, any>): string[] {
  const values = Array.isArray(manifest.resources) ? manifest.resources : []
  return [...new Set(values.map((resource: any) => String(resource?.id ?? "")).filter(Boolean))].sort()
}

function addedRemoved(before: string[], after: string[]): {added: string[]; removed: string[]} {
  const beforeSet = new Set(before)
  const afterSet = new Set(after)
  return {
    added: after.filter((entry) => !beforeSet.has(entry)),
    removed: before.filter((entry) => !afterSet.has(entry)),
  }
}

function parseRouteId(routeId: string): {method?: string; path?: string} {
  const match = /^([A-Z]+)\s+(.+)$/.exec(routeId.trim())
  if (match) return {method: match[1], path: match[2]}
  if (routeId.startsWith("/")) return {path: routeId}
  return {}
}

function schemaSummary(schema: unknown): Record<string, unknown> | undefined {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return undefined
  const record = schema as Record<string, unknown>
  const summary: Record<string, unknown> = {}
  if (typeof record.type === "string") summary.type = record.type
  if (Array.isArray(record.required)) {
    const required = record.required.filter((entry): entry is string => typeof entry === "string")
    if (required.length > 0) summary.required = required
  }
  if (record.properties && typeof record.properties === "object" && !Array.isArray(record.properties)) {
    summary.fields = Object.keys(record.properties as Record<string, unknown>)
  }
  return Object.keys(summary).length > 0 ? summary : undefined
}

function manifestEntryName(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim()
  if (!value || typeof value !== "object") return undefined
  const record = value as Record<string, unknown>
  for (const key of ["name", "id", "phase", "queue", "event"]) {
    const candidate = record[key]
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim()
  }
  return undefined
}

function stepNodeMetadata(
  routeId: string,
  pipeline: RoutePipeline,
  step: PipelineStep,
  order: number,
): Record<string, unknown> {
  return {
    ...(step.metadata ?? {}),
    routeId,
    step: step.name,
    kind: step.kind,
    order,
    origin: pipeline.origin,
    controller: pipeline.controller,
    handler: pipeline.handler,
    ...(step.durationMs !== undefined ? {durationMs: step.durationMs} : {}),
    ...(step.source ? {source: step.source} : {}),
  }
}

export class PipelinesService {
  private baseline: ManifestBaseline

  constructor(
    private readonly source: PipelineSource,
    private readonly manifestProvider: () => Record<string, any>,
    private readonly now: () => number = () => Date.now(),
    private readonly audit?: AuditService,
  ) {
    this.baseline = this.capture()
  }

  private capture(): ManifestBaseline {
    let manifest: Record<string, any> = {}
    try {
      manifest = structuredClone(this.manifestProvider()) as Record<string, any>
    } catch {
      manifest = {}
    }
    return {
      manifest,
      contracts: extractRouteContracts(manifest, this.source.pipelines),
      routeIds: routeIds(manifest, this.source.pipelines),
      capturedAt: new Date(this.now()).toISOString(),
    }
  }

  private require(principal: StudioPrincipal): void {
    if (!hasScope(principal, STUDIO_SCOPES.inspect) && !hasScope(principal, STUDIO_SCOPES.read)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.inspect})
    }
  }

  setPipelines(pipelines: RoutePipeline[]): void {
    this.source.pipelines = pipelines
  }

  routes(principal: StudioPrincipal): RoutePipeline[] {
    this.require(principal)
    return this.source.pipelines.map((pipeline) => structuredClone(pipeline))
  }

  pipeline(routeId: string, principal: StudioPrincipal): RoutePipeline {
    this.require(principal)
    const found = this.source.pipelines.find(
      (pipeline) => pipeline.routeId === routeId || encodeURIComponent(pipeline.routeId) === routeId,
    )
    if (!found) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "route", routeId})
    return structuredClone(found)
  }

  timeline(routeId: string, principal: StudioPrincipal): RouteTimelineStep[] {
    const pipeline = this.pipeline(routeId, principal)
    const steps: RouteTimelineStep[] = []
    let cursor = 0
    for (const step of pipeline.middleware) {
      const duration = step.durationMs ?? 0
      steps.push({name: step.name, kind: "middleware", durationMs: duration, status: "ok"})
      cursor += duration
    }
    for (const step of pipeline.guards) {
      const duration = step.durationMs ?? 0
      steps.push({name: step.name, kind: "guard", durationMs: duration, status: "ok"})
      cursor += duration
    }
    for (const step of pipeline.validation) {
      const duration = step.durationMs ?? 0
      steps.push({name: step.name, kind: "validation", durationMs: duration, status: "ok"})
      cursor += duration
    }
    if (pipeline.cache) {
      const duration = pipeline.cache.durationMs ?? 0
      steps.push({name: pipeline.cache.name, kind: "cache", durationMs: duration, status: "skipped"})
      cursor += duration
    }
    steps.push({name: pipeline.handler, kind: "handler", durationMs: 0, status: "ok"})
    for (const event of pipeline.events) steps.push({name: event, kind: "event", durationMs: 0, status: "ok"})
    for (const job of pipeline.jobs) steps.push({name: job, kind: "job", durationMs: 0, status: "ok"})
    return steps
  }

  graph(principal: StudioPrincipal, filters: {module?: string; kind?: string} = {}): PipelineGraph {
    this.require(principal)
    const nodes: GraphNode[] = []
    const edges: GraphEdge[] = []
    const seenNodeIds = new Set<string>()
    const seenEdgeKeys = new Set<string>()
    const manifestEventNames = new Set<string>()
    let truncated = false

    const addEdge = (source: string, target: string, kind: GraphEdge["kind"], label?: string): void => {
      if (source === target) return
      const key = `${source}|${target}|${kind ?? ""}|${label ?? ""}`
      if (seenEdgeKeys.has(key)) return
      seenEdgeKeys.add(key)
      edges.push({id: `${source}->${kind ?? "edge"}->${target}`, source, target, kind, ...(label ? {label} : {})})
    }

    const pushNode = (node: GraphNode): boolean => {
      if (filters.module && node.module && node.module !== filters.module) return false
      if (filters.kind && node.type !== filters.kind) return false
      if (seenNodeIds.has(node.id)) return true
      if (nodes.length >= MAX_GRAPH_NODES) {
        truncated = true
        return false
      }
      seenNodeIds.add(node.id)
      nodes.push(node)
      return true
    }

    for (const pipeline of this.source.pipelines) {
      const routeNodeId = `route:${pipeline.routeId}`
      const routeInfo = parseRouteId(pipeline.routeId)
      const routeMetadata: Record<string, unknown> = {
        routeId: pipeline.routeId,
        ...routeInfo,
        controller: pipeline.controller,
        handler: pipeline.handler,
        origin: pipeline.origin,
        ...(pipeline.source ? {source: pipeline.source} : {}),
        ...(pipeline.inputSchema !== undefined
          ? {inputSchema: schemaSummary(pipeline.inputSchema), hasInputSchema: true}
          : {}),
        ...(pipeline.outputSchema !== undefined
          ? {outputSchema: schemaSummary(pipeline.outputSchema), hasOutputSchema: true}
          : {}),
        middlewareCount: pipeline.middleware.length,
        guardCount: pipeline.guards.length,
        validationCount: pipeline.validation.length,
        hasCache: Boolean(pipeline.cache),
        eventCount: pipeline.events.length,
        jobCount: pipeline.jobs.length,
      }
      if (
        !pushNode({
          id: routeNodeId,
          type: "route",
          label: pipeline.routeId,
          module: pipeline.origin,
          origin: pipeline.origin,
          metadata: routeMetadata,
        })
      ) {
        continue
      }

      const chain: GraphNode[] = [
        ...pipeline.middleware.map((step, index) => ({
          id: `middleware:${pipeline.routeId}:${index}:${step.name}`,
          type: "middleware" as const,
          label: step.name,
          module: pipeline.origin,
          origin: pipeline.origin,
          metadata: stepNodeMetadata(pipeline.routeId, pipeline, step, index + 1),
        })),
        ...pipeline.guards.map((step, index) => ({
          id: `guard:${pipeline.routeId}:${index}:${step.name}`,
          type: "guard" as const,
          label: step.name,
          module: pipeline.origin,
          origin: pipeline.origin,
          metadata: stepNodeMetadata(pipeline.routeId, pipeline, step, pipeline.middleware.length + index + 1),
        })),
        ...pipeline.validation.map((step, index) => ({
          id: `validation:${pipeline.routeId}:${index}:${step.name}`,
          type: "validation" as const,
          label: step.name,
          module: pipeline.origin,
          origin: pipeline.origin,
          metadata: stepNodeMetadata(
            pipeline.routeId,
            pipeline,
            step,
            pipeline.middleware.length + pipeline.guards.length + index + 1,
          ),
        })),
        ...(pipeline.cache
          ? [
              {
                id: `cache:${pipeline.routeId}:${pipeline.cache.name}`,
                type: "cache" as const,
                label: pipeline.cache.name,
                module: pipeline.origin,
                origin: pipeline.origin,
                metadata: stepNodeMetadata(
                  pipeline.routeId,
                  pipeline,
                  pipeline.cache,
                  pipeline.middleware.length + pipeline.guards.length + pipeline.validation.length + 1,
                ),
              },
            ]
          : []),
        {
          id: `handler:${pipeline.routeId}`,
          type: "handler" as const,
          label: `${pipeline.controller}.${pipeline.handler}`,
          module: pipeline.origin,
          origin: pipeline.origin,
          metadata: {
            routeId: pipeline.routeId,
            controller: pipeline.controller,
            handler: pipeline.handler,
            origin: pipeline.origin,
            ...(pipeline.source ? {source: pipeline.source} : {}),
            events: pipeline.events,
            jobs: pipeline.jobs,
            ...(pipeline.inputSchema !== undefined ? {inputSchema: schemaSummary(pipeline.inputSchema)} : {}),
            ...(pipeline.outputSchema !== undefined ? {outputSchema: schemaSummary(pipeline.outputSchema)} : {}),
          },
        },
      ]

      let previous = routeNodeId
      let handlerNodeId: string | null = null
      for (const node of chain) {
        if (!pushNode(node)) continue
        addEdge(previous, node.id, "chain")
        previous = node.id
        if (node.type === "handler") handlerNodeId = node.id
      }

      if (handlerNodeId) {
        const controllerNodeId = `controller:${pipeline.controller}`
        if (
          pushNode({
            id: controllerNodeId,
            type: "controller",
            label: pipeline.controller,
            module: pipeline.origin,
            origin: pipeline.origin,
            metadata: {
              controller: pipeline.controller,
              module: pipeline.origin,
              source: pipeline.source,
              routes: [pipeline.routeId],
            },
          })
        ) {
          const controllerNode = nodes.find((node) => node.id === controllerNodeId)
          if (controllerNode) {
            const existingRoutes = Array.isArray(controllerNode.metadata?.routes)
              ? controllerNode.metadata!.routes.filter((entry): entry is string => typeof entry === "string")
              : []
            const routes = existingRoutes.includes(pipeline.routeId)
              ? existingRoutes
              : [...existingRoutes, pipeline.routeId]
            controllerNode.metadata = {...(controllerNode.metadata ?? {}), routes}
          }
          addEdge(handlerNodeId, controllerNodeId, "owns", "controller")
        }
        pipeline.events.forEach((event, index) => {
          const node: GraphNode = {
            id: `event:${pipeline.routeId}:${index}:${event}`,
            type: "event",
            label: event,
            module: pipeline.origin,
            origin: pipeline.origin,
            metadata: {
              routeId: pipeline.routeId,
              event,
              controller: pipeline.controller,
              handler: pipeline.handler,
              origin: pipeline.origin,
            },
          }
          manifestEventNames.add(event)
          if (pushNode(node)) addEdge(handlerNodeId, node.id, "triggers", "emits")
        })
        pipeline.jobs.forEach((job, index) => {
          const node: GraphNode = {
            id: `job:${pipeline.routeId}:${index}:${job}`,
            type: "job",
            label: job,
            module: pipeline.origin,
            origin: pipeline.origin,
            metadata: {
              routeId: pipeline.routeId,
              job,
              controller: pipeline.controller,
              handler: pipeline.handler,
              origin: pipeline.origin,
            },
          }
          if (pushNode(node)) addEdge(handlerNodeId, node.id, "triggers", "schedules")
        })
      }
    }

    const manifest = this.manifestProvider()

    for (const plugin of Array.isArray(manifest.plugins) ? manifest.plugins : []) {
      const name = typeof plugin === "string" ? plugin : String(plugin?.name ?? plugin?.id ?? "plugin")
      const metadata =
        plugin && typeof plugin === "object"
          ? {...plugin, pluginName: name, origin: plugin.origin ?? "manifest"}
          : {pluginName: name, origin: "manifest"}
      pushNode({
        id: `plugin:${name}`,
        type: "plugin",
        label: name,
        ...(typeof plugin === "object" && typeof plugin.module === "string" ? {module: plugin.module} : {}),
        origin: typeof plugin === "object" ? plugin.origin : "manifest",
        metadata,
      })
    }

    for (const hook of Array.isArray(manifest.hooks) ? manifest.hooks : []) {
      const name = manifestEntryName(hook)
      if (!name) continue
      pushNode({
        id: `hook:${name}`,
        type: "hook",
        label: name,
        origin: "manifest",
        metadata: hook && typeof hook === "object" ? {...hook} : {name, phase: name},
      })
    }

    const rawQueues = manifest.queues
    const queueEntries: unknown[] = Array.isArray(rawQueues)
      ? rawQueues
      : rawQueues && typeof rawQueues === "object"
        ? Object.entries(rawQueues as Record<string, unknown>).map(([name, value]) =>
            value && typeof value === "object" ? {name, ...(value as Record<string, unknown>)} : {name},
          )
        : []
    for (const queue of queueEntries) {
      const name = manifestEntryName(queue)
      if (!name) continue
      pushNode({
        id: `queue:${name}`,
        type: "queue",
        label: name,
        origin: "manifest",
        metadata: queue && typeof queue === "object" ? {...queue} : {name},
      })
    }

    const rawEvents = manifest.events
    const manifestEvents: Array<{name: string; metadata?: Record<string, unknown>}> = []
    if (Array.isArray(rawEvents)) {
      for (const event of rawEvents) {
        const name = manifestEntryName(event)
        if (name) manifestEvents.push({name, metadata: event && typeof event === "object" ? {...event} : undefined})
      }
    } else if (rawEvents && typeof rawEvents === "object") {
      const events = rawEvents as Record<string, unknown>
      for (const contract of Array.isArray(events.contracts) ? events.contracts : []) {
        const name = manifestEntryName(contract)
        if (name) {
          manifestEvents.push({
            name,
            metadata: contract && typeof contract === "object" ? {...contract} : undefined,
          })
        }
      }
      for (const subscriber of Array.isArray(events.subscribers) ? events.subscribers : []) {
        if (!subscriber || typeof subscriber !== "object") continue
        for (const name of Array.isArray((subscriber as any).events) ? (subscriber as any).events : []) {
          if (typeof name === "string" && name.trim()) manifestEvents.push({name: name.trim()})
        }
      }
    }
    for (const event of manifestEvents) {
      if (manifestEventNames.has(event.name)) continue
      pushNode({
        id: `event:manifest:${event.name}`,
        type: "event",
        label: event.name,
        origin: "manifest",
        metadata: {event: event.name, ...(event.metadata ?? {})},
      })
    }

    for (const resource of Array.isArray(manifest.resources) ? manifest.resources : []) {
      if (!resource || typeof resource !== "object") continue
      const moduleName = typeof resource.module === "string" && resource.module ? resource.module : "app"
      const name = String(resource.id ?? resource.name ?? "resource")
      const moduleId = `module:${moduleName}`
      if (
        pushNode({
          id: moduleId,
          type: "module",
          label: moduleName,
          origin: "manifest",
          metadata: {module: moduleName, origin: "manifest"},
        })
      ) {
        const schema = schemaSummary(resource.schema)
        const resourceId = `resource:${name}`
        if (
          pushNode({
            id: resourceId,
            type: "resource",
            label:
              typeof resource.label === "string" && resource.label
                ? resource.label
                : `${moduleName}.${resource.name ?? name}`,
            origin: "manifest",
            metadata: {
              id: resource.id,
              module: moduleName,
              name: resource.name,
              readOnly: resource.readOnly,
              actions: Array.isArray(resource.actions)
                ? resource.actions
                    .map((action: any) => (typeof action === "string" ? action : action?.name))
                    .filter(Boolean)
                : undefined,
              permissions: Array.isArray(resource.permissions) ? resource.permissions : undefined,
              ...(schema ? {schema} : {}),
            },
          })
        ) {
          addEdge(moduleId, resourceId, "exposes", "resource")
        }
      }
    }

    const byType: Record<string, number> = {}
    for (const node of nodes) byType[node.type] = (byType[node.type] ?? 0) + 1
    return {
      nodes,
      edges,
      stats: {
        nodes: nodes.length,
        edges: edges.length,
        routes: byType.route ?? 0,
        byType,
      },
      truncated,
      warning: truncated ? `Graph truncated at ${MAX_GRAPH_NODES} nodes.` : undefined,
    }
  }

  plugins(principal: StudioPrincipal): Array<Record<string, unknown>> {
    this.require(principal)
    return structuredClone(this.manifestProvider().plugins ?? [])
  }

  ecosystem(principal: StudioPrincipal): Record<string, unknown> {
    this.require(principal)
    const manifest = this.manifestProvider()
    return {
      generatedAt: new Date(this.now()).toISOString(),
      plugins: manifest.plugins ?? [],
      hooks: manifest.hooks ?? [],
      events: manifest.events ?? [],
      queues: manifest.queues ?? [],
      contracts: manifest.contracts ?? {},
      injection: manifest.injection ?? {},
      modules: manifest.resources
        ? [...new Set((manifest.resources as Array<{module: string}>).map((resource) => resource.module))]
        : [],
    }
  }

  manifest(principal: StudioPrincipal): Record<string, unknown> {
    this.require(principal)
    return structuredClone(this.manifestProvider())
  }

  /** Compares the live manifest and route contracts against the last baseline. */
  diff(principal: StudioPrincipal): ManifestDiff {
    this.require(principal)
    const current = this.capture()
    const contracts: ContractDiff[] = []
    const beforeRouteIds = this.baseline.routeIds
    const afterRouteIds = current.routeIds
    const contractRouteIds = new Set([...Object.keys(this.baseline.contracts), ...Object.keys(current.contracts)])
    const changedRoutes = new Set<string>()
    for (const routeId of [...contractRouteIds].sort()) {
      const before = this.baseline.contracts[routeId] ?? {}
      const after = current.contracts[routeId] ?? {}
      for (const direction of ["input", "output"] as const) {
        const beforeSchema = before[direction]
        const afterSchema = after[direction]
        if (beforeSchema === undefined && afterSchema === undefined) continue
        const diff: ContractDiff = {
          ...diffContracts(routeId, beforeSchema ?? null, afterSchema ?? null, {
            inputSchema: direction === "input",
          }),
          direction,
        }
        if (
          diff.beforeHash !== diff.afterHash ||
          diff.changes.length > 0 ||
          beforeSchema === undefined ||
          afterSchema === undefined
        ) {
          contracts.push(diff)
          if (diff.beforeHash !== diff.afterHash || diff.changes.length > 0) changedRoutes.add(routeId)
        }
      }
    }
    const addedRoutes = addedRemoved(beforeRouteIds, afterRouteIds).added
    const removedRoutes = addedRemoved(beforeRouteIds, afterRouteIds).removed
    for (const added of addedRoutes) changedRoutes.add(added)
    const diff: ManifestDiff = {
      baselineAt: this.baseline.capturedAt,
      currentAt: current.capturedAt,
      breaking: contracts.some((contract) => contract.breaking),
      contracts,
      routes: {
        added: addedRoutes,
        removed: removedRoutes,
        changed: [...changedRoutes].sort(),
      },
      plugins: addedRemoved(pluginNames(this.baseline.manifest), pluginNames(current.manifest)),
      resources: addedRemoved(resourceIds(this.baseline.manifest), resourceIds(current.manifest)),
      hooks: addedRemoved(stringList(this.baseline.manifest.hooks), stringList(current.manifest.hooks)),
      queues: addedRemoved(stringList(this.baseline.manifest.queues), stringList(current.manifest.queues)),
    }
    return diff
  }

  /** Captures the current manifest as the comparison baseline. */
  async snapshot(principal: StudioPrincipal, requestId?: string): Promise<{capturedAt: string}> {
    this.require(principal)
    this.baseline = this.capture()
    await this.audit?.record({
      action: "pipelines.snapshot",
      target: "manifest",
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId,
      after: {capturedAt: this.baseline.capturedAt, routes: Object.keys(this.baseline.contracts).length},
    })
    await this.audit?.emitEvent(
      STUDIO_EVENTS.PIPELINES_SNAPSHOT,
      {capturedAt: this.baseline.capturedAt, routes: Object.keys(this.baseline.contracts).length},
      {actorId: principal.actorId, tenantId: principal.tenantId ?? undefined, correlationId: requestId},
    )
    return {capturedAt: this.baseline.capturedAt}
  }
}
