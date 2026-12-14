import {STUDIO_SCOPES} from "../types.ts"

export interface AgentToolDescriptor {
  name: string
  description: string
  scopes: string[]
  inputSchema: Record<string, unknown>
  outputSchema?: Record<string, unknown>
}

export interface AgentEmbeddingDescriptor {
  collection: string
  description: string
  scopes: string[]
}

export interface AgentsHooks {
  readonly name: string
  tools?(): Promise<AgentToolDescriptor[]> | AgentToolDescriptor[]
  embeddings?(): Promise<AgentEmbeddingDescriptor[]> | AgentEmbeddingDescriptor[]
}

export const STUDIO_AGENT_TOOLS: AgentToolDescriptor[] = [
  {
    name: "studio.resources",
    description: "List exposed Studio resources and actions.",
    scopes: [STUDIO_SCOPES.read],
    inputSchema: {type: "object", properties: {}},
    outputSchema: {type: "object"},
  },
  {
    name: "studio.query",
    description: "Execute an authorized exploration query.",
    scopes: [STUDIO_SCOPES.query],
    inputSchema: {
      type: "object",
      properties: {module: {type: "string"}, resource: {type: "string"}, filter: {type: "string"}},
    },
  },
  {
    name: "studio.inspect",
    description: "Inspect queues, events, outbox or agent runs.",
    scopes: [STUDIO_SCOPES.inspect],
    inputSchema: {type: "object", properties: {kind: {type: "string"}, id: {type: "string"}}},
  },
  {
    name: "studio.playground",
    description: "Run a bounded playground action.",
    scopes: [STUDIO_SCOPES.playground],
    inputSchema: {
      type: "object",
      properties: {kind: {type: "string"}, target: {type: "string"}, input: {type: "object"}},
      required: ["kind", "target"],
    },
  },
  {
    name: "studio.pipeline",
    description: "Read a route pipeline or timeline.",
    scopes: [STUDIO_SCOPES.inspect],
    inputSchema: {type: "object", properties: {routeId: {type: "string"}}},
  },
  {
    name: "studio.observe",
    description: "Read in-memory performance and storage metrics.",
    scopes: [STUDIO_SCOPES.inspect],
    inputSchema: {type: "object", properties: {view: {type: "string", enum: ["summary", "metrics", "storage"]}}},
  },
  {
    name: "studio.database",
    description: "Introspect the project schema or run a guarded query.",
    scopes: [STUDIO_SCOPES.dbRead, STUDIO_SCOPES.dbWrite],
    inputSchema: {
      type: "object",
      properties: {action: {type: "string", enum: ["schema", "rows", "query"]}, sql: {type: "string"}},
    },
  },
  {
    name: "studio.replay",
    description: "Replay a request or job with explicit confirmation.",
    scopes: [STUDIO_SCOPES.replay],
    inputSchema: {type: "object", properties: {kind: {type: "string"}, id: {type: "string"}, force: {type: "boolean"}}},
  },
]

export class AgentsHookRegistry {
  private hooks: AgentsHooks | null = null

  use(hooks: AgentsHooks): void {
    this.hooks = hooks
  }

  get active(): AgentsHooks | null {
    return this.hooks
  }

  async tools(): Promise<AgentToolDescriptor[]> {
    const extra = this.hooks?.tools ? await this.hooks.tools() : []
    return [...STUDIO_AGENT_TOOLS, ...extra]
  }

  async embeddings(): Promise<AgentEmbeddingDescriptor[]> {
    return this.hooks?.embeddings ? this.hooks.embeddings() : []
  }
}
