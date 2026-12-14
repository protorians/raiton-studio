import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import {type RoutePipeline, STUDIO_SCOPES, type StudioPrincipal} from "../types.ts"
import {hasScope} from "./auth.ts"

export interface PipelineSource {
  pipelines: RoutePipeline[]
}

export interface GraphNode {
  id: string
  type:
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
}

export interface PipelineGraph {
  nodes: GraphNode[]
  edges: GraphEdge[]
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

export class PipelinesService {
  constructor(
    private readonly source: PipelineSource,
    private readonly manifestProvider: () => Record<string, any>,
    private readonly now: () => number = () => Date.now(),
  ) {}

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
    let truncated = false

    const pushNode = (node: GraphNode): boolean => {
      if (filters.module && node.module && node.module !== filters.module) return false
      if (filters.kind && node.type !== filters.kind) return false
      if (nodes.length >= MAX_GRAPH_NODES) {
        truncated = true
        return false
      }
      nodes.push(node)
      return true
    }

    for (const pipeline of this.source.pipelines) {
      const routeNodeId = `route:${pipeline.routeId}`
      if (!pushNode({id: routeNodeId, type: "route", label: pipeline.routeId, module: pipeline.origin})) continue
      const chain: GraphNode[] = [
        ...pipeline.middleware.map((step, index) => ({
          id: `middleware:${pipeline.routeId}:${index}:${step.name}`,
          type: "middleware" as const,
          label: step.name,
        })),
        ...pipeline.guards.map((step, index) => ({
          id: `guard:${pipeline.routeId}:${index}:${step.name}`,
          type: "guard" as const,
          label: step.name,
        })),
        ...pipeline.validation.map((step, index) => ({
          id: `validation:${pipeline.routeId}:${index}:${step.name}`,
          type: "validation" as const,
          label: step.name,
        })),
        ...(pipeline.cache
          ? [
              {
                id: `cache:${pipeline.routeId}:${pipeline.cache.name}`,
                type: "cache" as const,
                label: pipeline.cache.name,
              },
            ]
          : []),
        {
          id: `handler:${pipeline.routeId}`,
          type: "handler" as const,
          label: `${pipeline.controller}.${pipeline.handler}`,
        },
        ...pipeline.events.map((event, index) => ({
          id: `event:${pipeline.routeId}:${index}:${event}`,
          type: "event" as const,
          label: event,
        })),
        ...pipeline.jobs.map((job, index) => ({
          id: `job:${pipeline.routeId}:${index}:${job}`,
          type: "job" as const,
          label: job,
        })),
      ]
      let previous = routeNodeId
      for (const node of chain) {
        if (!pushNode(node)) continue
        edges.push({id: `${previous}->${node.id}`, source: previous, target: node.id})
        previous = node.id
      }
    }

    const manifest = this.manifestProvider()
    for (const plugin of manifest.plugins ?? []) {
      const name = typeof plugin === "string" ? plugin : String(plugin.name ?? plugin.id ?? "plugin")
      pushNode({
        id: `plugin:${name}`,
        type: "plugin",
        label: name,
        origin: typeof plugin === "object" ? plugin.origin : undefined,
        metadata: typeof plugin === "object" ? plugin : undefined,
      })
    }

    return {
      nodes,
      edges,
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
}
