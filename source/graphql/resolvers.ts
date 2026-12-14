import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import type {StudioServices} from "../services/index.ts"
import type {StudioPrincipal} from "../types.ts"

export interface GraphqlContext {
  principal: StudioPrincipal
  requestId?: string
}

export type GraphqlResolver = (args: Record<string, any>, context: GraphqlContext) => Promise<unknown> | unknown

export interface StudioGraphqlSchema {
  typeDefs: string
  resolvers: Record<string, GraphqlResolver>
}

export function createGraphqlResolvers(services: StudioServices): StudioGraphqlSchema {
  const requireCrud = () => {
    if (!services.config.capabilities.crud) {
      throw new StudioError(STUDIO_ERRORS.CAPABILITY_DISABLED, {capability: "crud"})
    }
  }
  const requireCapability = (capability: keyof StudioServices["config"]["capabilities"]) => {
    if (!services.config.capabilities[capability]) {
      throw new StudioError(STUDIO_ERRORS.CAPABILITY_DISABLED, {capability})
    }
  }

  return {
    typeDefs: `type Query {
  session: JSON
  capabilities: JSON
  resources: JSON
  resourceItems(module: String!, resource: String!, limit: Int, offset: Int): JSON
  queues: JSON
  events: JSON
  architecture(layer: String, kind: String, origin: String): JSON
}
type Mutation {
  runPlayground(kind: String!, target: String!, input: JSON): JSON
  replayRequest(id: String!, force: Boolean): JSON
}`,
    resolvers: {
      session: async (_args, context) => services.session.build(context.principal),
      capabilities: async () => services.manifest.build().capabilities,
      resources: async (_args, context) => {
        requireCrud()
        return services.manifest.build(context.principal).resources
      },
      resourceItems: async (args, context) => {
        requireCrud()
        return services.crud.list(
          String(args.module),
          String(args.resource),
          {limit: args.limit, offset: args.offset},
          context.principal,
          context.requestId,
        )
      },
      queues: async (_args, context) => {
        requireCapability("inspectors")
        return services.inspectors.queues(context.principal)
      },
      events: async (_args, context) => {
        requireCapability("inspectors")
        return services.inspectors.events(context.principal)
      },
      architecture: async (args, context) => {
        requireCapability("architecture")
        return services.architecture.map(context.principal, {
          layer: args.layer,
          kind: args.kind,
          origin: args.origin,
        })
      },
      runPlayground: async (args, context) => {
        requireCapability("playground")
        return services.playground.run(
          {kind: args.kind, target: String(args.target), input: args.input},
          context.principal,
          context.requestId,
        )
      },
      replayRequest: async (args, context) => {
        requireCapability("debugTools")
        return services.debug.replay(
          String(args.id),
          {force: args.force === true},
          context.principal,
          context.requestId,
        )
      },
    },
  }
}

/**
 * Minimal GraphQL document executor for root fields. This is a convenience
 * surface for tests and simple clients; production hosts usually mount Raiton
 * GraphQL with the same resolvers.
 */
export async function executeGraphql(
  query: string,
  variables: Record<string, any>,
  context: GraphqlContext,
  schema: StudioGraphqlSchema,
): Promise<Record<string, unknown>> {
  const fieldMatch = /^\s*(?:query|mutation)?\s*\{?\s*([a-zA-Z_][a-zA-Z0-9_]*)(?:\s*\(([^)]*)\))?/m.exec(query)
  if (!fieldMatch) {
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "query", hint: "Invalid GraphQL document."})
  }
  const field = fieldMatch[1]!
  const resolver = schema.resolvers[field]
  if (!resolver) {
    throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {field})
  }
  const args: Record<string, any> = {}
  const argsRaw = fieldMatch[2]
  if (argsRaw) {
    for (const pair of argsRaw.split(",")) {
      const [rawKey, rawValue] = pair.split(":").map((item) => item?.trim())
      if (!rawKey || !rawValue) continue
      if (rawValue.startsWith("$")) {
        args[rawKey] = variables[rawValue.slice(1)]
      } else if (/^-?\d+(\.\d+)?$/.test(rawValue)) {
        args[rawKey] = Number(rawValue)
      } else if (rawValue === "true" || rawValue === "false") {
        args[rawKey] = rawValue === "true"
      } else {
        args[rawKey] = rawValue.replace(/^"|"$/g, "")
      }
    }
  }
  for (const [key, value] of Object.entries(variables)) {
    if (!(key in args) && new RegExp(`\\$${key}\\b`).test(argsRaw ?? "")) args[key] = value
  }
  const data = await resolver(args, context)
  return {data: {[field]: data}}
}
