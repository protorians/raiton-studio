import {randomUUID} from "node:crypto"
import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import {createGraphqlResolvers, executeGraphql} from "../graphql/resolvers.ts"
import {errorResponse, intParam, jsonResponse, readJsonBody, sseResponse} from "../http/helpers.ts"
import type {StudioKernel} from "../kernel.ts"
import {createMcpServer} from "../mcp/tools.ts"
import type {StudioServices} from "../services/index.ts"
import {securityHeaders} from "../services/security.ts"
import type {StudioCapabilityId, StudioPrincipal} from "../types.ts"
import {ArchitectureController, architectureOptions} from "./architecture.controller.ts"
import {CrudController} from "./crud.controller.ts"
import {DatabaseController} from "./database.controller.ts"
import {DebugController} from "./debug.controller.ts"
import {HubController} from "./hub.controller.ts"
import {InspectorsController} from "./inspectors.controller.ts"
import {ManifestController} from "./manifest.controller.ts"
import {ObservabilityController} from "./observability.controller.ts"
import {PipelinesController} from "./pipelines.controller.ts"
import {PlaygroundController} from "./playground.controller.ts"
import {SavedViewsController} from "./saved-views.controller.ts"
import {SeedsController} from "./seeds.controller.ts"
import {StudioController} from "./studio.controller.ts"

export interface RouteContext {
  request: Request
  url: URL
  params: Record<string, string>
  query: URLSearchParams
  principal: StudioPrincipal
  requestId: string
}

export interface RouteDefinition {
  method: string
  pattern: string[]
  capability?: StudioCapabilityId
  public?: boolean
  safe?: boolean
  label: string
  handler: (context: RouteContext) => Promise<unknown> | unknown
}

function capabilityEnabled(services: StudioServices, capability: StudioCapabilityId): boolean {
  const flags: Record<StudioCapabilityId, keyof StudioServices["config"]["capabilities"]> = {
    crud: "crud",
    "data-explorer": "dataExplorer",
    inspectors: "inspectors",
    playground: "playground",
    "agent-console": "agentConsole",
    seeds: "seeds",
    pipelines: "pipelines",
    "debug-tools": "debugTools",
    observability: "observability",
    database: "database",
    hub: "hub",
    architecture: "architecture",
  }
  return services.config.capabilities[flags[capability]]
}

function matchRoute(pattern: string[], segments: string[]): Record<string, string> | null {
  if (pattern.length !== segments.length) return null
  const params: Record<string, string> = {}
  for (let index = 0; index < pattern.length; index += 1) {
    const expected = pattern[index]!
    const actual = segments[index]!
    if (expected.startsWith(":")) {
      params[expected.slice(1)] = actual
    } else if (expected !== actual) {
      return null
    }
  }
  return params
}

export function createRoutes(kernel: StudioKernel, services: StudioServices): RouteDefinition[] {
  const studio = new StudioController(services, kernel)
  const manifest = new ManifestController(services)
  const crud = new CrudController(services)
  const inspectors = new InspectorsController(services)
  const playground = new PlaygroundController(services)
  const pipelines = new PipelinesController(services)
  const architecture = new ArchitectureController(services)
  const debug = new DebugController(services)
  const observability = new ObservabilityController(services)
  const database = new DatabaseController(services)
  const seeds = new SeedsController(services)
  const savedViews = new SavedViewsController(services)
  const hub = new HubController(services, kernel)
  const mcp = createMcpServer(services)
  const graphql = createGraphqlResolvers(services)

  return [
    // Studio
    {
      method: "GET",
      pattern: ["health"],
      public: true,
      safe: true,
      label: "GET /health",
      handler: () => studio.health(),
    },
    {
      method: "GET",
      pattern: ["session"],
      label: "GET /session",
      safe: true,
      handler: ({principal}) => studio.session(principal),
    },
    {
      method: "GET",
      pattern: ["capabilities"],
      label: "GET /capabilities",
      safe: true,
      handler: ({principal}) => studio.capabilities(principal),
    },
    {
      method: "GET",
      pattern: ["summary"],
      label: "GET /summary",
      safe: true,
      handler: ({principal}) => studio.healthCard(principal),
    },
    {
      method: "GET",
      pattern: ["diagnostics"],
      label: "GET /diagnostics",
      safe: true,
      handler: ({principal}) => studio.diagnostics(principal),
    },

    // Manifest & resources
    {
      method: "GET",
      pattern: ["manifest"],
      capability: "crud",
      label: "GET /manifest",
      safe: true,
      handler: ({principal}) => manifest.manifest(principal),
    },
    {
      method: "GET",
      pattern: ["resources"],
      capability: "crud",
      label: "GET /resources",
      safe: true,
      handler: ({principal}) => manifest.resources(principal),
    },
    {
      method: "GET",
      pattern: ["resources", ":module", ":resource"],
      capability: "crud",
      label: "GET /resources/:module/:resource",
      safe: true,
      handler: ({params, principal}) => {
        const resource = manifest.resource(params.module!, params.resource!, principal)
        if (!resource) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: `${params.module}.${params.resource}`})
        return resource
      },
    },
    {
      method: "GET",
      pattern: ["resources", ":module", ":resource", "items"],
      capability: "crud",
      label: "GET /resources/:module/:resource/items",
      safe: true,
      handler: ({params, query, principal, requestId}) =>
        crud.list(
          params.module!,
          params.resource!,
          {
            limit: intParam(queryUrl(query), "limit", 50),
            offset: intParam(queryUrl(query), "offset", 0),
            cursor: query.get("cursor") ?? undefined,
            sort: query.get("sort") ?? undefined,
            filter: query.get("filter") ?? undefined,
          },
          principal,
          requestId,
        ),
    },
    {
      method: "POST",
      pattern: ["resources", ":module", ":resource", "items"],
      capability: "crud",
      label: "POST /resources/:module/:resource/items",
      handler: async ({request, params, principal, requestId}) => {
        const body = await readJsonBody(request)
        return jsonResponse(
          await crud.create(params.module!, params.resource!, body.data ?? body, principal, requestId),
          {status: 201},
        )
      },
    },
    {
      method: "GET",
      pattern: ["resources", ":module", ":resource", "items", ":id"],
      capability: "crud",
      label: "GET /resources/:module/:resource/items/:id",
      safe: true,
      handler: ({params, principal, requestId}) =>
        crud.get(params.module!, params.resource!, params.id!, principal, requestId),
    },
    {
      method: "PATCH",
      pattern: ["resources", ":module", ":resource", "items", ":id"],
      capability: "crud",
      label: "PATCH /resources/:module/:resource/items/:id",
      handler: async ({request, params, principal, requestId}) => {
        const body = await readJsonBody(request)
        return crud.update(params.module!, params.resource!, params.id!, body.data ?? body, principal, requestId)
      },
    },
    {
      method: "DELETE",
      pattern: ["resources", ":module", ":resource", "items", ":id"],
      capability: "crud",
      label: "DELETE /resources/:module/:resource/items/:id",
      handler: async ({params, principal, requestId}) => {
        await crud.delete(params.module!, params.resource!, params.id!, principal, requestId)
        return new Response(null, {status: 204, headers: {"Cache-Control": "no-store"}})
      },
    },
    {
      method: "POST",
      pattern: ["resources", ":module", ":resource", "export"],
      capability: "data-explorer",
      label: "POST /resources/:module/:resource/export",
      handler: async ({request, params, principal, requestId}) => {
        const body = await readJsonBody(request)
        return crud.export(params.module!, params.resource!, body, principal, requestId)
      },
    },

    // Saved views (data explorer)
    {
      method: "GET",
      pattern: ["saved-views"],
      capability: "data-explorer",
      label: "GET /saved-views",
      safe: true,
      handler: ({query, principal}) =>
        savedViews.list(
          {
            resourceId: query.get("resourceId") ?? undefined,
            shared: query.get("shared") === null ? undefined : query.get("shared") === "true",
          },
          principal,
        ),
    },
    {
      method: "GET",
      pattern: ["saved-views", ":id"],
      capability: "data-explorer",
      label: "GET /saved-views/:id",
      safe: true,
      handler: ({params, principal}) => savedViews.get(params.id!, principal),
    },
    {
      method: "POST",
      pattern: ["saved-views"],
      capability: "data-explorer",
      label: "POST /saved-views",
      handler: async ({request, principal, requestId}) => {
        const body = await readJsonBody(request)
        return jsonResponse(await savedViews.create(body as any, principal, requestId), {status: 201})
      },
    },
    {
      method: "PATCH",
      pattern: ["saved-views", ":id"],
      capability: "data-explorer",
      label: "PATCH /saved-views/:id",
      handler: async ({request, params, principal, requestId}) => {
        const body = await readJsonBody(request)
        return savedViews.update(params.id!, body as any, principal, requestId)
      },
    },
    {
      method: "DELETE",
      pattern: ["saved-views", ":id"],
      capability: "data-explorer",
      label: "DELETE /saved-views/:id",
      handler: async ({params, principal, requestId}) => {
        await savedViews.delete(params.id!, principal, requestId)
        return new Response(null, {status: 204, headers: {"Cache-Control": "no-store"}})
      },
    },

    // Playground
    {
      method: "POST",
      pattern: ["playground", "run"],
      capability: "playground",
      label: "POST /playground/run",
      handler: async ({request, principal, requestId}) => {
        const body = await readJsonBody(request)
        if (!body.kind || !body.target) {
          throw new StudioError(STUDIO_ERRORS.VALIDATION, {hint: "kind and target are required."})
        }
        return playground.run(
          {
            kind: body.kind,
            target: String(body.target),
            input: body.input,
            timeoutMs: body.timeoutMs,
            maxCost: body.maxCost,
            cost: body.cost,
          },
          principal,
          requestId,
        )
      },
    },
    {
      method: "GET",
      pattern: ["playground", "runs"],
      capability: "playground",
      label: "GET /playground/runs",
      safe: true,
      handler: ({principal}) => playground.history(principal),
    },

    // Inspectors and agents
    {
      method: "GET",
      pattern: ["inspectors", "queues"],
      capability: "inspectors",
      label: "GET /inspectors/queues",
      safe: true,
      handler: ({principal}) => inspectors.queues(principal),
    },
    {
      method: "GET",
      pattern: ["inspectors", "queues", ":queue", "jobs"],
      capability: "inspectors",
      label: "GET /inspectors/queues/:queue/jobs",
      safe: true,
      handler: ({params, query, principal}) =>
        inspectors.jobs(
          params.queue!,
          {
            status: query.get("status") ?? undefined,
            limit: intParam(queryUrl(query), "limit", 50),
          },
          principal,
        ),
    },
    {
      method: "GET",
      pattern: ["inspectors", "jobs", ":id"],
      capability: "inspectors",
      label: "GET /inspectors/jobs/:id",
      safe: true,
      handler: ({params, principal}) => inspectors.job(params.id!, principal),
    },
    {
      method: "POST",
      pattern: ["inspectors", "jobs", ":id", "replay"],
      capability: "inspectors",
      label: "POST /inspectors/jobs/:id/replay",
      handler: async ({request, params, principal, requestId}) => {
        const body = await readJsonBody(request)
        return inspectors.replayJob(
          params.id!,
          {force: body.force === true || body.confirmation === true},
          principal,
          requestId,
        )
      },
    },
    {
      method: "GET",
      pattern: ["inspectors", "events"],
      capability: "inspectors",
      label: "GET /inspectors/events",
      safe: true,
      handler: ({principal}) => inspectors.events(principal),
    },
    {
      method: "GET",
      pattern: ["inspectors", "outbox"],
      capability: "inspectors",
      label: "GET /inspectors/outbox",
      safe: true,
      handler: ({principal}) => inspectors.outbox(principal),
    },
    {
      method: "GET",
      pattern: ["agents", "runs"],
      capability: "agent-console",
      label: "GET /agents/runs",
      safe: true,
      handler: ({principal}) => inspectors.agentRuns(principal),
    },
    {
      method: "GET",
      pattern: ["agents", "runs", ":id"],
      capability: "agent-console",
      label: "GET /agents/runs/:id",
      safe: true,
      handler: ({params, principal}) => inspectors.agentRun(params.id!, principal),
    },
    {
      method: "POST",
      pattern: ["agents", "runs", ":id", "replay"],
      capability: "agent-console",
      label: "POST /agents/runs/:id/replay",
      handler: async ({request, params, principal, requestId}) => {
        const body = await readJsonBody(request)
        return inspectors.replayAgent(
          params.id!,
          {force: body.force === true || body.confirmation === true},
          principal,
          requestId,
        )
      },
    },
    {
      method: "POST",
      pattern: ["agents", "runs", ":id", "approve"],
      capability: "agent-console",
      label: "POST /agents/runs/:id/approve",
      handler: async ({request, params, principal, requestId}) => {
        const body = await readJsonBody(request)
        return inspectors.approveAgent(params.id!, {approved: body.approved !== false}, principal, requestId)
      },
    },

    // Pipelines
    {
      method: "GET",
      pattern: ["pipelines", "manifest"],
      capability: "pipelines",
      label: "GET /pipelines/manifest",
      safe: true,
      handler: ({principal}) => pipelines.manifest(principal),
    },
    {
      method: "GET",
      pattern: ["pipelines", "routes"],
      capability: "pipelines",
      label: "GET /pipelines/routes",
      safe: true,
      handler: ({principal}) => pipelines.routes(principal),
    },
    {
      method: "GET",
      pattern: ["pipelines", "routes", ":routeId", "pipeline"],
      capability: "pipelines",
      label: "GET /pipelines/routes/:routeId/pipeline",
      safe: true,
      handler: ({params, principal}) => pipelines.route(params.routeId!, principal),
    },
    {
      method: "GET",
      pattern: ["pipelines", "routes", ":routeId", "timeline"],
      capability: "pipelines",
      label: "GET /pipelines/routes/:routeId/timeline",
      safe: true,
      handler: ({params, principal}) => pipelines.timeline(params.routeId!, principal),
    },
    {
      method: "GET",
      pattern: ["pipelines", "graph"],
      capability: "pipelines",
      label: "GET /pipelines/graph",
      safe: true,
      handler: ({query, principal}) =>
        pipelines.graph(principal, {module: query.get("module") ?? undefined, kind: query.get("kind") ?? undefined}),
    },
    {
      method: "GET",
      pattern: ["pipelines", "plugins"],
      capability: "pipelines",
      label: "GET /pipelines/plugins",
      safe: true,
      handler: ({principal}) => pipelines.plugins(principal),
    },
    {
      method: "GET",
      pattern: ["pipelines", "ecosystem"],
      capability: "pipelines",
      label: "GET /pipelines/ecosystem",
      safe: true,
      handler: ({principal}) => pipelines.ecosystem(principal),
    },
    {
      method: "GET",
      pattern: ["pipelines", "diff"],
      capability: "pipelines",
      label: "GET /pipelines/diff",
      safe: true,
      handler: ({principal}) => pipelines.diff(principal),
    },
    {
      method: "POST",
      pattern: ["pipelines", "snapshot"],
      capability: "pipelines",
      label: "POST /pipelines/snapshot",
      handler: ({principal, requestId}) => pipelines.snapshot(principal, requestId),
    },

    // Architecture map (deterministic, no AI)
    {
      method: "GET",
      pattern: ["architecture", "map"],
      capability: "architecture",
      label: "GET /architecture/map",
      safe: true,
      handler: ({query, principal}) => architecture.map(principal, architectureOptions(query)),
    },
    {
      method: "GET",
      pattern: ["architecture", "diagram"],
      capability: "architecture",
      label: "GET /architecture/diagram",
      safe: true,
      handler: ({query, principal}) => architecture.diagram(principal, architectureOptions(query)),
    },
    {
      method: "GET",
      pattern: ["architecture", "summary"],
      capability: "architecture",
      label: "GET /architecture/summary",
      safe: true,
      handler: ({query, principal}) => architecture.summary(principal, architectureOptions(query)),
    },
    {
      method: "GET",
      pattern: ["architecture", "export"],
      capability: "architecture",
      label: "GET /architecture/export",
      safe: true,
      handler: async ({query, principal, requestId}) => {
        const format = (query.get("format") ?? "html").toLowerCase()
        if (!["html", "json", "diagram"].includes(format)) {
          throw new StudioError(STUDIO_ERRORS.VALIDATION, {
            field: "format",
            value: format,
            hint: "Expected html, json or diagram.",
          })
        }
        const nonce = randomUUID().replace(/-/g, "")
        const output = await architecture.export(principal, {
          ...architectureOptions(query),
          format,
          requestId,
          nonce,
        })
        if (format === "html") {
          return new Response(output.html, {
            status: 200,
            headers: {
              ...securityHeaders({nonce}),
              "Content-Type": output.contentType,
              "Content-Disposition": `attachment; filename="${output.filename}"`,
              "Cache-Control": "no-store",
            },
          })
        }
        return jsonResponse(format === "diagram" ? output.diagram : output.graph, {
          headers: {"Content-Disposition": `attachment; filename="${output.filename}"`},
        })
      },
    },

    // Debug
    {
      method: "GET",
      pattern: ["debug", "requests"],
      capability: "debug-tools",
      label: "GET /debug/requests",
      safe: true,
      handler: ({query, principal}) =>
        debug.requests(
          {
            route: query.get("route") ?? undefined,
            status: intParam(queryUrl(query), "status"),
            since: query.get("since") ?? undefined,
            actorId: query.get("actorId") ?? undefined,
            correlationId: query.get("correlationId") ?? undefined,
            limit: intParam(queryUrl(query), "limit", 50),
          },
          principal,
        ),
    },
    {
      method: "GET",
      pattern: ["debug", "requests", ":id"],
      capability: "debug-tools",
      label: "GET /debug/requests/:id",
      safe: true,
      handler: ({params, principal}) => debug.request(params.id!, principal),
    },
    {
      method: "GET",
      pattern: ["debug", "explain", ":id"],
      capability: "debug-tools",
      label: "GET /debug/explain/:id",
      safe: true,
      handler: ({params, principal}) => debug.explain(params.id!, principal),
    },
    {
      method: "POST",
      pattern: ["debug", "replay", ":id"],
      capability: "debug-tools",
      label: "POST /debug/replay/:id",
      handler: async ({request, params, principal, requestId}) => {
        const body = await readJsonBody(request)
        return debug.replay(
          params.id!,
          {force: body.force === true || body.confirmation === true},
          principal,
          requestId,
        )
      },
    },
    {
      method: "GET",
      pattern: ["debug", "logs"],
      capability: "debug-tools",
      label: "GET /debug/logs",
      safe: true,
      handler: ({principal}) => debug.logs(principal),
    },
    {
      method: "GET",
      pattern: ["debug", "logs", "stream"],
      capability: "debug-tools",
      label: "GET /debug/logs/stream",
      safe: true,
      handler: async ({request, principal}) => {
        const lines = await debug.logs(principal)
        return sseResponse(request, {events: lines.map((line) => ({event: "log", data: line}))})
      },
    },

    // Observability
    {
      method: "GET",
      pattern: ["observability", "summary"],
      capability: "observability",
      label: "GET /observability/summary",
      safe: true,
      handler: ({principal}) => observability.summary(principal),
    },
    {
      method: "GET",
      pattern: ["observability", "metrics"],
      capability: "observability",
      label: "GET /observability/metrics",
      safe: true,
      handler: ({query, principal}) => observability.metrics(query.get("range") ?? "15m", principal),
    },
    {
      method: "GET",
      pattern: ["observability", "storage"],
      capability: "observability",
      label: "GET /observability/storage",
      safe: true,
      handler: ({principal}) => observability.storage(principal),
    },
    {
      method: "GET",
      pattern: ["observability", "logs", "stream"],
      capability: "observability",
      label: "GET /observability/logs/stream",
      safe: true,
      handler: async ({request, principal}) => {
        const lines = await observability.logs(principal)
        return sseResponse(request, {events: lines.map((line) => ({event: "log", data: line}))})
      },
    },
    {
      method: "GET",
      pattern: ["observability", "metrics", "stream"],
      capability: "observability",
      label: "GET /observability/metrics/stream",
      safe: true,
      handler: ({request, query, principal}) => {
        const range = query.get("range") ?? "15m"
        return sseResponse(request, {
          events: () =>
            (async function* () {
              const windows = await observability.metrics(range, principal)
              for (const window of windows) yield {event: "metric", data: window as unknown}
            })(),
        })
      },
    },

    // Database
    {
      method: "GET",
      pattern: ["database", "schema"],
      capability: "database",
      label: "GET /database/schema",
      safe: true,
      handler: ({principal}) => database.schema(principal),
    },
    {
      method: "GET",
      pattern: ["database", "tables", ":table", "rows"],
      capability: "database",
      label: "GET /database/tables/:table/rows",
      safe: true,
      handler: ({params, query, principal}) =>
        database.rows(
          params.table!,
          {
            limit: intParam(queryUrl(query), "limit", 50),
            offset: intParam(queryUrl(query), "offset", 0),
            sort: query.get("sort") ?? undefined,
            filter: query.get("filter") ?? undefined,
          },
          principal,
        ),
    },
    {
      method: "POST",
      pattern: ["database", "query"],
      capability: "database",
      label: "POST /database/query",
      handler: async ({request, principal, requestId}) => {
        const body = await readJsonBody(request)
        return database.query(body as any, principal, requestId)
      },
    },
    {
      method: "POST",
      pattern: ["database", "explain"],
      capability: "database",
      label: "POST /database/explain",
      handler: async ({request, principal}) => {
        const body = await readJsonBody(request)
        return database.explain({sql: body.sql}, principal)
      },
    },
    {
      method: "POST",
      pattern: ["database", "export"],
      capability: "database",
      label: "POST /database/export",
      handler: async ({request, principal}) => {
        const body = await readJsonBody(request)
        return database.export(body as any, principal)
      },
    },

    // Seeds
    {
      method: "GET",
      pattern: ["seeds"],
      capability: "seeds",
      label: "GET /seeds",
      safe: true,
      handler: ({principal}) => seeds.list(principal),
    },
    {
      method: "POST",
      pattern: ["seeds", ":id", "apply"],
      capability: "seeds",
      label: "POST /seeds/:id/apply",
      handler: async ({request, params, principal, requestId}) => {
        const body = await readJsonBody(request)
        return seeds.apply(params.id!, body, principal, requestId)
      },
    },

    // Hub
    {
      method: "GET",
      pattern: ["hub", "health"],
      capability: "hub",
      public: true,
      safe: true,
      label: "GET /hub/health",
      handler: () => hub.health(),
    },
    {
      method: "GET",
      pattern: ["hub", "summary"],
      capability: "hub",
      label: "GET /hub/summary",
      safe: true,
      handler: ({principal}) => hub.summary(principal),
    },
    {
      method: "GET",
      pattern: ["hub", "projects"],
      capability: "hub",
      label: "GET /hub/projects",
      safe: true,
      handler: async ({query}) => ({projects: await hub.projects(query.get("force") === "true")}),
    },

    // MCP bridge (tools enforce their own capabilities and scopes)
    {
      method: "GET",
      pattern: ["mcp", "tools"],
      label: "GET /mcp/tools",
      safe: true,
      handler: () => ({tools: mcp.listTools()}),
    },
    {
      method: "POST",
      pattern: ["mcp", "call"],
      label: "POST /mcp/call",
      handler: async ({request, principal, requestId}) => {
        const body = await readJsonBody(request)
        if (!body.name) throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "name"})
        return mcp.call(String(body.name), body.input ?? {}, {principal, requestId})
      },
    },

    // Optional GraphQL surface
    {
      method: "POST",
      pattern: ["graphql"],
      capability: "crud",
      label: "POST /graphql",
      handler: async ({request, principal, requestId}) => {
        const body = await readJsonBody(request)
        return executeGraphql(String(body.query ?? ""), body.variables ?? {}, {principal, requestId}, graphql)
      },
    },
  ]
}

function queryUrl(query: URLSearchParams): URL {
  return new URL(`http://local/?${query.toString()}`)
}

export class StudioApiController {
  readonly routes: RouteDefinition[]

  constructor(
    private readonly kernel: StudioKernel,
    private readonly services: StudioServices,
  ) {
    this.routes = createRoutes(kernel, services)
  }

  async handle(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const pathname = url.pathname
    const base = this.services.config.basePath
    if (pathname !== base && !pathname.startsWith(`${base}/`)) {
      return errorResponse(new StudioError(STUDIO_ERRORS.NOT_FOUND))
    }
    const rest = pathname.slice(base.length)
    let segments: string[]
    try {
      segments = rest
        .split("/")
        .filter(Boolean)
        .map((segment) => decodeURIComponent(segment))
    } catch {
      return errorResponse(new StudioError(STUDIO_ERRORS.VALIDATION, {hint: "Malformed URL."}))
    }
    if (segments[0] !== "api") {
      return errorResponse(new StudioError(STUDIO_ERRORS.NOT_FOUND))
    }
    segments.shift()
    if (!this.services.config.enabled) {
      return errorResponse(new StudioError(STUDIO_ERRORS.DISABLED))
    }

    const candidates: Array<{route: RouteDefinition; params: Record<string, string>}> = []
    for (const route of this.routes) {
      const params = matchRoute(route.pattern, segments)
      if (params) candidates.push({route, params})
    }
    if (candidates.length === 0) {
      return errorResponse(new StudioError(STUDIO_ERRORS.NOT_FOUND))
    }
    const matched = candidates.find((candidate) => candidate.route.method === request.method)
    if (!matched) {
      return errorResponse(new StudioError(STUDIO_ERRORS.METHOD_NOT_ALLOWED))
    }
    const {route, params} = matched

    const requestId = request.headers.get("x-request-id") ?? randomUUID()
    const started = this.services.now()
    let principal: StudioPrincipal | null = null
    let status = 200
    try {
      if (route.capability && !capabilityEnabled(this.services, route.capability)) {
        throw new StudioError(STUDIO_ERRORS.CAPABILITY_DISABLED, {capability: route.capability})
      }
      if (!route.public) {
        principal = await this.services.principal(request)
      }
      const result = await route.handler({
        request,
        url,
        params,
        query: url.searchParams,
        principal: principal ?? {
          actorId: "public",
          tenantId: null,
          scopes: [],
        },
        requestId,
      })
      if (result instanceof Response) {
        status = result.status
        return result
      }
      status = 200
      return jsonResponse(result)
    } catch (error) {
      const response = errorResponse(error)
      status = response.status
      return response
    } finally {
      this.recordTrace(request, route, params, segments, principal, requestId, status, this.services.now() - started)
    }
  }

  private recordTrace(
    request: Request,
    route: RouteDefinition,
    params: Record<string, string>,
    segments: string[],
    principal: StudioPrincipal | null,
    requestId: string,
    status: number,
    durationMs: number,
  ): void {
    const adapter = this.services.debugAdapter as unknown as {
      record?: (trace: import("../types.ts").RequestTrace) => unknown
    }
    if (typeof adapter.record !== "function") return
    const routeLabel = route.label.replace(/:([a-zA-Z]+)/g, (_match, name: string) => params[name] ?? "")
    adapter.record({
      requestId,
      route: routeLabel,
      method: request.method,
      status,
      durationMs,
      actorId: principal?.actorId ?? null,
      tenantId: principal?.tenantId ?? null,
      correlationId: requestId,
      timestamp: new Date(this.services.now()).toISOString(),
      timeline: [
        {name: "router", kind: "middleware", startMs: 0, durationMs: 0, status: "ok"},
        {name: route.label, kind: "handler", startMs: 0, durationMs, status: status >= 400 ? "error" : "ok"},
      ],
      rootCause: status >= 400 ? `HTTP ${status}` : undefined,
      replayable: route.safe === true || request.method === "GET" || request.method === "HEAD",
      redacted: true,
      errorCode: status >= 400 && segments.length >= 0 ? `HTTP_${status}` : undefined,
    })
  }
}

export function createStudioApiController(kernel: StudioKernel, services: StudioServices): StudioApiController {
  return new StudioApiController(kernel, services)
}
