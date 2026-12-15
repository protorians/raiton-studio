import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import type {StudioServices} from "../services/index.ts"
import {ALL_STUDIO_SCOPES, STUDIO_SCOPES, type StudioCapabilityId, type StudioPrincipal} from "../types.ts"
import {McpPolicy} from "./policy.ts"

export interface McpToolContext {
  principal: StudioPrincipal
  requestId?: string
}

export interface McpToolResult {
  content: Array<{type: "json"; json: unknown}>
  isError?: boolean
}

export interface McpTool {
  name: string
  description: string
  capability?: StudioCapabilityId
  scopes: string[]
  inputSchema: Record<string, unknown>
  outputSchema?: Record<string, unknown>
  audit: boolean
  rateLimit: {maxCallsPerMinute: number}
  execute(input: Record<string, any>, context: McpToolContext): Promise<unknown>
}

export interface McpServer {
  listTools(): Array<Omit<McpTool, "execute">>
  call(name: string, input: Record<string, any>, context: McpToolContext): Promise<McpToolResult>
}

function capabilityGate(services: StudioServices, capability: StudioCapabilityId): void {
  if (!services.config.capabilities[capabilityKey(capability)]) {
    throw new StudioError(STUDIO_ERRORS.CAPABILITY_DISABLED, {capability})
  }
}

function capabilityKey(capability: StudioCapabilityId): keyof StudioServices["config"]["capabilities"] {
  const map: Record<StudioCapabilityId, keyof StudioServices["config"]["capabilities"]> = {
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
  return map[capability]
}

export function createMcpTools(services: StudioServices): McpTool[] {
  return [
    {
      name: "studio.resources",
      description: "List exposed Studio resources and actions.",
      capability: "crud",
      scopes: [STUDIO_SCOPES.read],
      inputSchema: {type: "object", properties: {module: {type: "string"}}},
      outputSchema: {type: "object", properties: {resources: {type: "array"}}},
      audit: true,
      rateLimit: {maxCallsPerMinute: 120},
      async execute(input, context) {
        capabilityGate(services, "crud")
        const manifest = services.manifest.build(context.principal)
        const resources = input.module
          ? manifest.resources.filter((resource) => resource.module === input.module)
          : manifest.resources
        return {resources}
      },
    },
    {
      name: "studio.query",
      description: "Execute an authorized exploration query on a resource.",
      capability: "data-explorer",
      scopes: [STUDIO_SCOPES.query, STUDIO_SCOPES.read],
      inputSchema: {
        type: "object",
        properties: {
          module: {type: "string"},
          resource: {type: "string"},
          id: {type: "string"},
          limit: {type: "integer"},
          offset: {type: "integer"},
          filter: {type: "string"},
          sort: {type: "string"},
        },
        required: ["module", "resource"],
      },
      outputSchema: {type: "object", additionalProperties: true},
      audit: true,
      rateLimit: {maxCallsPerMinute: 120},
      async execute(input, context) {
        capabilityGate(services, "data-explorer")
        if (input.id) {
          return services.crud.get(
            String(input.module),
            String(input.resource),
            String(input.id),
            context.principal,
            context.requestId,
          )
        }
        return services.crud.list(
          String(input.module),
          String(input.resource),
          {
            limit: input.limit,
            offset: input.offset,
            filter: input.filter,
            sort: input.sort,
          },
          {...context.principal, scopes: [...context.principal.scopes, STUDIO_SCOPES.query]},
          context.requestId,
        )
      },
    },
    {
      name: "studio.inspect",
      description: "Inspect queues, jobs, events, outbox or agent runs.",
      capability: "inspectors",
      scopes: [STUDIO_SCOPES.inspect],
      inputSchema: {
        type: "object",
        properties: {
          kind: {type: "string", enum: ["queues", "jobs", "job", "events", "outbox", "agents", "agent"]},
          id: {type: "string"},
          queue: {type: "string"},
          status: {type: "string"},
        },
        required: ["kind"],
      },
      outputSchema: {type: "object", additionalProperties: true},
      audit: true,
      rateLimit: {maxCallsPerMinute: 120},
      async execute(input, context) {
        capabilityGate(services, "inspectors")
        switch (input.kind) {
          case "queues":
            return {queues: await services.inspectors.queues(context.principal)}
          case "jobs":
            return services.inspectors.jobs(String(input.queue ?? ""), {status: input.status}, context.principal)
          case "job":
            return services.inspectors.job(String(input.id), context.principal)
          case "events":
            return {events: await services.inspectors.events(context.principal)}
          case "outbox":
            return {outbox: await services.inspectors.outbox(context.principal)}
          case "agents":
            return services.inspectors.agentRuns(context.principal)
          case "agent":
            return services.inspectors.agentRun(String(input.id), context.principal)
          default:
            throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "kind"})
        }
      },
    },
    {
      name: "studio.playground",
      description: "Execute a bounded playground action.",
      capability: "playground",
      scopes: [STUDIO_SCOPES.playground],
      inputSchema: {
        type: "object",
        properties: {
          kind: {type: "string", enum: ["command", "query", "route", "mcp"]},
          target: {type: "string"},
          input: {type: "object"},
          timeoutMs: {type: "integer"},
          maxCost: {type: "number"},
          cost: {type: "number"},
        },
        required: ["kind", "target"],
      },
      outputSchema: {type: "object", additionalProperties: true},
      audit: true,
      rateLimit: {maxCallsPerMinute: 30},
      async execute(input, context) {
        capabilityGate(services, "playground")
        const result = await services.playground.run(
          {
            kind: input.kind,
            target: String(input.target),
            input: input.input,
            timeoutMs: input.timeoutMs,
            maxCost: input.maxCost,
            cost: input.cost,
          },
          context.principal,
          context.requestId,
        )
        return {run: result.run, output: result.output}
      },
    },
    {
      name: "studio.pipeline",
      description: "Read the route graph and timeline of a route.",
      capability: "pipelines",
      scopes: [STUDIO_SCOPES.inspect],
      inputSchema: {
        type: "object",
        properties: {
          routeId: {type: "string"},
          view: {type: "string", enum: ["routes", "pipeline", "timeline", "graph", "plugins", "ecosystem", "diff"]},
        },
        required: ["view"],
      },
      outputSchema: {type: "object", additionalProperties: true},
      audit: true,
      rateLimit: {maxCallsPerMinute: 120},
      async execute(input, context) {
        capabilityGate(services, "pipelines")
        switch (input.view) {
          case "routes":
            return {routes: services.pipelines.routes(context.principal)}
          case "pipeline":
            return services.pipelines.pipeline(String(input.routeId ?? ""), context.principal)
          case "timeline":
            return {timeline: services.pipelines.timeline(String(input.routeId ?? ""), context.principal)}
          case "graph":
            return services.pipelines.graph(context.principal)
          case "plugins":
            return {plugins: services.pipelines.plugins(context.principal)}
          case "ecosystem":
            return services.pipelines.ecosystem(context.principal)
          case "diff":
            return services.pipelines.diff(context.principal)
          default:
            throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "view"})
        }
      },
    },
    {
      name: "studio.architecture",
      description: "Map the application architecture or features from artifacts, bindings and injection without AI.",
      capability: "architecture",
      scopes: [STUDIO_SCOPES.inspect, STUDIO_SCOPES.read],
      inputSchema: {
        type: "object",
        properties: {
          view: {type: "string", enum: ["map", "diagram", "summary"]},
          title: {type: "string"},
          layer: {type: "string"},
          kind: {type: "string"},
          origin: {type: "string"},
        },
        required: ["view"],
      },
      outputSchema: {type: "object", additionalProperties: true},
      audit: true,
      rateLimit: {maxCallsPerMinute: 60},
      async execute(input, context) {
        capabilityGate(services, "architecture")
        const options = {
          title: input.title ? String(input.title) : undefined,
          layer: input.layer ? String(input.layer) : undefined,
          kind: input.kind ? String(input.kind) : undefined,
          origin: input.origin ? String(input.origin) : undefined,
        }
        switch (input.view) {
          case "map":
            return services.architecture.map(context.principal, options)
          case "diagram":
            return services.architecture.diagram(context.principal, options)
          case "summary":
            return services.architecture.summary(context.principal, options)
          default:
            throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "view"})
        }
      },
    },
    {
      name: "studio.observe",
      description: "Read in-memory performance and storage metrics.",
      capability: "observability",
      scopes: [STUDIO_SCOPES.inspect],
      inputSchema: {
        type: "object",
        properties: {view: {type: "string", enum: ["summary", "metrics", "storage"]}, range: {type: "string"}},
        required: ["view"],
      },
      outputSchema: {type: "object", additionalProperties: true},
      audit: true,
      rateLimit: {maxCallsPerMinute: 120},
      async execute(input, context) {
        capabilityGate(services, "observability")
        switch (input.view) {
          case "summary":
            return services.observability.summary(context.principal)
          case "metrics":
            return {
              windows: await services.observability.metricsWindows(
                parseRange(String(input.range ?? "15m")),
                context.principal,
              ),
            }
          case "storage":
            return services.observability.storage(context.principal)
          default:
            throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "view"})
        }
      },
    },
    {
      name: "studio.database",
      description: "Introspect the project schema or run a guarded query.",
      capability: "database",
      scopes: [STUDIO_SCOPES.dbRead, STUDIO_SCOPES.dbWrite],
      inputSchema: {
        type: "object",
        properties: {
          action: {type: "string", enum: ["schema", "rows", "query", "explain"]},
          table: {type: "string"},
          sql: {type: "string"},
          confirmation: {type: "boolean"},
          limit: {type: "integer"},
          offset: {type: "integer"},
          filter: {type: "string"},
          sort: {type: "string"},
        },
        required: ["action"],
      },
      outputSchema: {type: "object", additionalProperties: true},
      audit: true,
      rateLimit: {maxCallsPerMinute: 60},
      async execute(input, context) {
        capabilityGate(services, "database")
        switch (input.action) {
          case "schema":
            return services.database.schema(context.principal)
          case "rows":
            return services.database.rows(
              String(input.table ?? ""),
              {limit: input.limit, offset: input.offset, filter: input.filter, sort: input.sort},
              context.principal,
            )
          case "query":
            return services.database.query(
              {sql: String(input.sql ?? ""), confirmation: input.confirmation === true},
              context.principal,
              context.requestId,
            )
          case "explain":
            return services.database.explain({sql: String(input.sql ?? "")}, context.principal)
          default:
            throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "action"})
        }
      },
    },
    {
      name: "studio.replay",
      description: "Replay a request or job with explicit confirmation.",
      capability: "debug-tools",
      scopes: [STUDIO_SCOPES.replay],
      inputSchema: {
        type: "object",
        properties: {
          kind: {type: "string", enum: ["request", "job", "agent"]},
          id: {type: "string"},
          force: {type: "boolean"},
        },
        required: ["kind", "id"],
      },
      outputSchema: {type: "object", additionalProperties: true},
      audit: true,
      rateLimit: {maxCallsPerMinute: 30},
      async execute(input, context) {
        const force = input.force === true
        switch (input.kind) {
          case "request":
            capabilityGate(services, "debug-tools")
            return services.debug.replay(String(input.id), {force}, context.principal, context.requestId)
          case "job":
            capabilityGate(services, "inspectors")
            return services.inspectors.replayJob(String(input.id), {force}, context.principal, context.requestId)
          case "agent":
            capabilityGate(services, "agent-console")
            return services.inspectors.replayAgent(String(input.id), {force}, context.principal, context.requestId)
          default:
            throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "kind"})
        }
      },
    },
  ]
}

function parseRange(range: string): number {
  if (range === "5m") return 5
  return 15
}

export function createMcpServer(services: StudioServices, options: {maxCallsPerMinute?: number} = {}): McpServer {
  const policy = new McpPolicy({audit: services.audit, now: services.now, maxCallsPerMinute: options.maxCallsPerMinute})
  const tools = createMcpTools(services)
  const byName = new Map(tools.map((tool) => [tool.name, tool]))

  return {
    listTools() {
      return tools.map(({execute: _execute, ...meta}) => meta)
    },
    async call(name, input, context) {
      const tool = byName.get(name)
      if (!tool) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {tool: name})
      await policy.authorize(tool.name, tool.scopes, context.principal, context.requestId)
      await policy.rateLimit(tool.name, context.principal, context.requestId)
      if (input && typeof input === "object" && typeof (input as any).scopes === "string") {
        // Input never grants scopes: the principal is the only authority.
      }
      const result = await tool.execute(input ?? {}, context)
      if (tool.audit) {
        await services.audit.record({
          action: `mcp:${tool.name}`,
          target: tool.name,
          actorId: context.principal.actorId,
          tenantId: context.principal.tenantId,
          requestId: context.requestId,
          after: {ok: true},
        })
      }
      return {content: [{type: "json", json: result}]}
    },
  }
}

export {ALL_STUDIO_SCOPES}
