import {CONTRACT_VERSION, STUDIO_VERSION} from "../types.ts"

export interface OpenApiDocument {
  openapi: string
  info: {title: string; version: string; description: string}
  servers: Array<{url: string; variables?: Record<string, unknown>}>
  security: Array<Record<string, string[]>>
  tags: Array<{name: string}>
  paths: Record<string, Record<string, unknown>>
  components: Record<string, unknown>
}

const ERROR_SCHEMA = {
  type: "object",
  required: ["error", "code", "status", "message"],
  properties: {
    error: {type: "boolean", const: true},
    code: {type: "string"},
    status: {type: "integer"},
    message: {type: "string"},
    docsUrl: {type: "string"},
    details: {type: "object", additionalProperties: true},
  },
}

function ok(schema: Record<string, unknown>, description = "Success"): Record<string, unknown> {
  return {
    description,
    content: {"application/json": {schema}},
  }
}

function errorResponse(ref: string, description: string): Record<string, unknown> {
  return {description, content: {"application/json": {schema: {$ref: `#/components/schemas/${ref}`}}}}
}

function op(
  operationId: string,
  summary: string,
  tags: string[],
  responses: Record<string, unknown>,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {operationId, summary, tags, responses, ...extra}
}

export function buildOpenApiDocument(basePath = "/studio"): OpenApiDocument {
  const paths: OpenApiDocument["paths"] = {
    "/session": {
      get: op("getSession", "Current actor, tenant, scopes and capabilities", ["session"], {
        "200": ok({$ref: "#/components/schemas/Session"}),
        "401": errorResponse("Error", "Unauthorized"),
      }),
    },
    "/diagnostics": {
      get: op("getDiagnostics", "Configuration, adapter, migration and compatibility diagnostics", ["session"], {
        "200": ok({type: "object", additionalProperties: true}),
      }),
    },
    "/manifest": {
      get: op("getManifest", "Filtered manifest for the UI", ["manifest"], {
        "200": ok({$ref: "#/components/schemas/Manifest"}),
      }),
    },
    "/capabilities": {
      get: op("getCapabilities", "Enabled capabilities", ["manifest"], {
        "200": ok({type: "array", items: {$ref: "#/components/schemas/Capability"}}),
      }),
    },
    "/resources": {
      get: op("listResources", "Exposed resources", ["resources"], {
        "200": ok({type: "array", items: {$ref: "#/components/schemas/Resource"}}),
      }),
    },
    "/resources/{module}/{resource}": {
      get: op(
        "getResource",
        "Resource metadata",
        ["resources"],
        {"200": ok({$ref: "#/components/schemas/Resource"}), "404": errorResponse("Error", "Not found")},
        {
          parameters: [
            {name: "module", in: "path", required: true, schema: {type: "string"}},
            {name: "resource", in: "path", required: true, schema: {type: "string"}},
          ],
        },
      ),
    },
    "/resources/{module}/{resource}/items": {
      get: op(
        "listResourceItems",
        "Paginated resource items",
        ["resources"],
        {"200": ok({$ref: "#/components/schemas/Page"})},
        {
          parameters: [
            {name: "module", in: "path", required: true, schema: {type: "string"}},
            {name: "resource", in: "path", required: true, schema: {type: "string"}},
            {name: "limit", in: "query", schema: {type: "integer", default: 50, maximum: 500}},
            {name: "offset", in: "query", schema: {type: "integer", default: 0}},
            {name: "sort", in: "query", schema: {type: "string"}},
            {name: "filter", in: "query", schema: {type: "string"}},
          ],
        },
      ),
      post: op(
        "createResourceItem",
        "Create through the CQRS handler",
        ["resources"],
        {"201": ok({type: "object", additionalProperties: true}), "422": errorResponse("Error", "Validation")},
        {
          requestBody: {
            required: true,
            content: {"application/json": {schema: {type: "object", additionalProperties: true}}},
          },
        },
      ),
    },
    "/resources/{module}/{resource}/items/{id}": {
      get: op("getResourceItem", "Resource item", ["resources"], {
        "200": ok({type: "object", additionalProperties: true}),
        "404": errorResponse("Error", "Not found"),
      }),
      patch: op("updateResourceItem", "Update through the CQRS handler", ["resources"], {
        "200": ok({type: "object", additionalProperties: true}),
        "422": errorResponse("Error", "Validation"),
      }),
      delete: op("deleteResourceItem", "Delete through the CQRS handler", ["resources"], {
        "204": {description: "Deleted"},
        "409": errorResponse("Error", "Conflict"),
      }),
    },
    "/resources/{module}/{resource}/export": {
      post: op("exportResourceItems", "Controlled export", ["resources"], {
        "200": ok({type: "object", additionalProperties: true}),
      }),
    },
    "/saved-views": {
      get: op(
        "listSavedViews",
        "Saved data-explorer views",
        ["resources"],
        {"200": ok({type: "array", items: {$ref: "#/components/schemas/SavedView"}})},
        {
          parameters: [
            {name: "resourceId", in: "query", schema: {type: "string"}},
            {name: "shared", in: "query", schema: {type: "boolean"}},
          ],
        },
      ),
      post: op("createSavedView", "Save an explorer view", ["resources"], {
        "201": ok({$ref: "#/components/schemas/SavedView"}),
        "422": errorResponse("Error", "Validation"),
      }),
    },
    "/saved-views/{id}": {
      get: op("getSavedView", "Saved view detail", ["resources"], {
        "200": ok({$ref: "#/components/schemas/SavedView"}),
        "404": errorResponse("Error", "Not found"),
      }),
      patch: op("updateSavedView", "Update a saved view", ["resources"], {
        "200": ok({$ref: "#/components/schemas/SavedView"}),
      }),
      delete: op("deleteSavedView", "Delete a saved view", ["resources"], {
        "204": {description: "Deleted"},
      }),
    },
    "/playground/run": {
      post: op("runPlayground", "Run a bounded action", ["playground"], {
        "200": ok({$ref: "#/components/schemas/PlaygroundRunResult"}),
        "429": errorResponse("Error", "Rate limited"),
      }),
    },
    "/inspectors/queues": {
      get: op("listQueues", "Queues and counters", ["inspectors"], {
        "200": ok({type: "array", items: {$ref: "#/components/schemas/Queue"}}),
      }),
    },
    "/inspectors/queues/{queue}/jobs": {
      get: op(
        "listJobs",
        "Queue jobs",
        ["inspectors"],
        {"200": ok({$ref: "#/components/schemas/Page"})},
        {
          parameters: [
            {name: "queue", in: "path", required: true, schema: {type: "string"}},
            {name: "status", in: "query", schema: {type: "string"}},
            {name: "limit", in: "query", schema: {type: "integer", default: 50, maximum: 500}},
          ],
        },
      ),
    },
    "/inspectors/jobs/{id}/replay": {
      post: op(
        "replayJob",
        "Audited job replay",
        ["inspectors"],
        {"200": ok({type: "object", additionalProperties: true}), "409": errorResponse("Error", "Conflict")},
        {
          parameters: [{name: "id", in: "path", required: true, schema: {type: "string"}}],
          requestBody: {
            required: true,
            content: {"application/json": {schema: {$ref: "#/components/schemas/ReplayRequest"}}},
          },
        },
      ),
    },
    "/inspectors/events": {
      get: op("listEvents", "Events and outbox", ["inspectors"], {
        "200": ok({type: "array", items: {type: "object", additionalProperties: true}}),
      }),
    },
    "/inspectors/outbox": {
      get: op("listOutbox", "Outbox entries", ["inspectors"], {
        "200": ok({type: "array", items: {type: "object", additionalProperties: true}}),
      }),
    },
    "/agents/runs": {
      get: op("listAgentRuns", "Agent runs", ["agents"], {"200": ok({$ref: "#/components/schemas/Page"})}),
    },
    "/agents/runs/{id}": {
      get: op("getAgentRun", "Agent run detail", ["agents"], {
        "200": ok({type: "object", additionalProperties: true}),
        "404": errorResponse("Error", "Not found"),
      }),
    },
    "/agents/runs/{id}/replay": {
      post: op("replayAgentRun", "Replay an agent run", ["agents"], {
        "200": ok({type: "object", additionalProperties: true}),
      }),
    },
    "/agents/runs/{id}/approve": {
      post: op("approveAgentRun", "Approve an agent decision", ["agents"], {
        "200": ok({type: "object", additionalProperties: true}),
      }),
    },
    "/pipelines/manifest": {
      get: op("getPipelineManifest", "Manifest for graphs", ["pipelines"], {
        "200": ok({type: "object", additionalProperties: true}),
      }),
    },
    "/pipelines/routes": {
      get: op("listPipelineRoutes", "Routes and pipelines", ["pipelines"], {
        "200": ok({type: "array", items: {$ref: "#/components/schemas/RoutePipeline"}}),
      }),
    },
    "/pipelines/routes/{routeId}/pipeline": {
      get: op(
        "getRoutePipeline",
        "Route pipeline",
        ["pipelines"],
        {"200": ok({$ref: "#/components/schemas/RoutePipeline"}), "404": errorResponse("Error", "Not found")},
        {
          parameters: [{name: "routeId", in: "path", required: true, schema: {type: "string"}}],
        },
      ),
    },
    "/pipelines/graph": {
      get: op("getPipelineGraph", "Pipeline graph", ["pipelines"], {
        "200": ok({type: "object", additionalProperties: true}),
      }),
    },
    "/pipelines/plugins": {
      get: op("listPlugins", "Plugins, hooks and artifacts", ["pipelines"], {
        "200": ok({type: "array", items: {type: "object", additionalProperties: true}}),
      }),
    },
    "/pipelines/ecosystem": {
      get: op("getEcosystem", "Packages, modules and diagnostics", ["pipelines"], {
        "200": ok({type: "object", additionalProperties: true}),
      }),
    },
    "/pipelines/diff": {
      get: op("getManifestDiff", "Manifest and contract diff against the last baseline", ["pipelines"], {
        "200": ok({$ref: "#/components/schemas/ManifestDiff"}),
      }),
    },
    "/pipelines/snapshot": {
      post: op("snapshotManifest", "Capture the current manifest as the diff baseline", ["pipelines"], {
        "200": ok({type: "object", properties: {capturedAt: {type: "string"}}}),
      }),
    },
    "/architecture/map": {
      get: op(
        "getArchitectureMap",
        "Deterministic architecture graph from artifacts, bindings and injection",
        ["architecture"],
        {
          "200": ok({type: "object", additionalProperties: true}),
          "422": errorResponse("Error", "Validation"),
        },
        {
          parameters: [
            {name: "title", in: "query", schema: {type: "string"}},
            {name: "layer", in: "query", schema: {type: "string"}},
            {name: "kind", in: "query", schema: {type: "string"}},
            {name: "origin", in: "query", schema: {type: "string"}},
          ],
        },
      ),
    },
    "/architecture/diagram": {
      get: op("getArchitectureDiagram", "Archify-compatible architecture diagram IR", ["architecture"], {
        "200": ok({type: "object", additionalProperties: true}),
      }),
    },
    "/architecture/summary": {
      get: op("getArchitectureSummary", "Architecture map summary", ["architecture"], {
        "200": ok({type: "object", additionalProperties: true}),
      }),
    },
    "/architecture/export": {
      get: op(
        "exportArchitectureMap",
        "Download the standalone HTML map, JSON graph or diagram IR",
        ["architecture"],
        {
          "200": {description: "Architecture export"},
          "422": errorResponse("Error", "Validation"),
        },
        {
          parameters: [
            {name: "format", in: "query", schema: {type: "string", enum: ["html", "json", "diagram"], default: "html"}},
            {name: "title", in: "query", schema: {type: "string"}},
          ],
        },
      ),
    },
    "/debug/requests": {
      get: op(
        "listRequests",
        "Filtered request journal",
        ["debug"],
        {"200": ok({type: "array", items: {$ref: "#/components/schemas/RequestTrace"}})},
        {
          parameters: [
            {name: "route", in: "query", schema: {type: "string"}},
            {name: "status", in: "query", schema: {type: "integer"}},
            {name: "since", in: "query", schema: {type: "string"}},
            {name: "limit", in: "query", schema: {type: "integer", default: 50, maximum: 200}},
          ],
        },
      ),
    },
    "/debug/requests/{id}": {
      get: op("getRequest", "Request detail", ["debug"], {
        "200": ok({$ref: "#/components/schemas/RequestTrace"}),
        "404": errorResponse("Error", "Not found"),
      }),
    },
    "/debug/explain/{requestId}": {
      get: op("explainRequest", "Root cause and actions", ["debug"], {
        "200": ok({$ref: "#/components/schemas/RequestTrace"}),
      }),
    },
    "/debug/replay/{requestId}": {
      post: op(
        "replayRequest",
        "Confirmed request replay",
        ["debug"],
        {"200": ok({$ref: "#/components/schemas/RequestTrace"}), "409": errorResponse("Error", "Conflict")},
        {
          requestBody: {
            required: true,
            content: {"application/json": {schema: {$ref: "#/components/schemas/ReplayRequest"}}},
          },
        },
      ),
    },
    "/debug/logs": {
      get: op("listDebugLogs", "Redacted log lines", ["debug"], {
        "200": ok({type: "array", items: {type: "object", additionalProperties: true}}),
      }),
    },
    "/debug/logs/stream": {
      get: op("streamDebugLogs", "Redacted logs SSE stream", ["debug"], {"200": {description: "SSE stream"}}),
    },
    "/observability/summary": {
      get: op("getObservabilitySummary", "Performance and storage summary", ["observability"], {
        "200": ok({type: "object", additionalProperties: true}),
      }),
    },
    "/observability/metrics": {
      get: op(
        "getMetrics",
        "In-memory metric windows",
        ["observability"],
        {"200": ok({type: "array", items: {$ref: "#/components/schemas/MetricsWindow"}})},
        {
          parameters: [{name: "range", in: "query", schema: {type: "string", enum: ["5m", "15m"], default: "15m"}}],
        },
      ),
    },
    "/observability/storage": {
      get: op("getStorage", "Storage snapshot", ["observability"], {
        "200": ok({$ref: "#/components/schemas/StorageSnapshot"}),
      }),
    },
    "/observability/logs/stream": {
      get: op("streamObservabilityLogs", "Redacted logs SSE stream", ["observability"], {
        "200": {description: "SSE stream"},
      }),
    },
    "/database/schema": {
      get: op("getDatabaseSchema", "Project database introspection", ["database"], {
        "200": ok({$ref: "#/components/schemas/DatabaseInspection"}),
        "404": errorResponse("Error", "Not found"),
      }),
    },
    "/database/tables/{table}/rows": {
      get: op(
        "getTableRows",
        "Server-side paginated rows",
        ["database"],
        {"200": ok({$ref: "#/components/schemas/Page"})},
        {
          parameters: [
            {name: "table", in: "path", required: true, schema: {type: "string"}},
            {name: "limit", in: "query", schema: {type: "integer", default: 50, maximum: 500}},
            {name: "offset", in: "query", schema: {type: "integer", default: 0}},
            {name: "sort", in: "query", schema: {type: "string"}},
            {name: "filter", in: "query", schema: {type: "string"}},
          ],
        },
      ),
    },
    "/database/query": {
      post: op(
        "runDatabaseQuery",
        "Guarded SQL query",
        ["database"],
        {
          "200": ok({type: "object", additionalProperties: true}),
          "403": errorResponse("Error", "Forbidden"),
          "422": errorResponse("Error", "Validation"),
        },
        {
          requestBody: {
            required: true,
            content: {"application/json": {schema: {$ref: "#/components/schemas/DatabaseQueryRequest"}}},
          },
        },
      ),
    },
    "/database/explain": {
      post: op("explainDatabaseQuery", "Execution plan", ["database"], {
        "200": ok({type: "object", additionalProperties: true}),
      }),
    },
    "/database/export": {
      post: op("exportDatabaseTable", "Controlled export", ["database"], {
        "200": ok({type: "object", additionalProperties: true}),
      }),
    },
    "/seeds": {
      get: op("listSeeds", "Seed packs", ["seeds"], {
        "200": ok({type: "array", items: {$ref: "#/components/schemas/SeedPack"}}),
      }),
    },
    "/seeds/{id}/apply": {
      post: op("applySeed", "Confirmed seed application", ["seeds"], {
        "200": ok({type: "object", additionalProperties: true}),
      }),
    },
    "/hub/summary": {
      get: op("getHubSummary", "Instance summary for the hub", ["hub"], {
        "200": ok({$ref: "#/components/schemas/ProjectSummary"}),
      }),
    },
    "/hub/health": {
      get: op(
        "getHubHealth",
        "Public health",
        ["hub"],
        {
          "200": ok({
            type: "object",
            properties: {status: {type: "string", enum: ["ok", "degraded", "down"]}, version: {type: "string"}},
          }),
        },
        {security: []},
      ),
    },
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "@raiton/studio API",
      version: STUDIO_VERSION,
      description:
        "Studio back office and developer console API. Mounted under {basePath}/api with bearer authentication.",
    },
    servers: [
      {
        url: "{basePath}/api",
        variables: {basePath: {default: basePath, description: "Configurable same-origin Studio base path"}},
      },
    ],
    security: [{bearerAuth: []}],
    tags: [
      "session",
      "manifest",
      "resources",
      "playground",
      "inspectors",
      "agents",
      "pipelines",
      "architecture",
      "debug",
      "observability",
      "database",
      "seeds",
      "hub",
    ].map((name) => ({name})),
    paths,
    components: {
      securitySchemes: {bearerAuth: {type: "http", scheme: "bearer", bearerFormat: "opaque"}},
      schemas: {
        Error: ERROR_SCHEMA,
        Session: {
          type: "object",
          required: ["actorId", "capabilities"],
          properties: {
            actorId: {type: "string"},
            tenantId: {type: "string", nullable: true},
            scopes: {type: "array", items: {type: "string"}},
            capabilities: {type: "array", items: {type: "string"}},
            locale: {type: "string", enum: ["en", "zh-CN", "hi", "es", "fr"]},
            basePath: {type: "string"},
          },
        },
        Capability: {
          type: "object",
          required: ["name", "enabled"],
          properties: {
            name: {type: "string"},
            enabled: {type: "boolean"},
            dependsOn: {type: "array", items: {type: "string"}},
            reason: {type: "string", nullable: true},
          },
        },
        Manifest: {
          type: "object",
          required: ["schemaVersion", "resources", "routes", "capabilities"],
          properties: {
            schemaVersion: {type: "string"},
            framework: {type: "object", additionalProperties: true},
            resources: {type: "array", items: {$ref: "#/components/schemas/Resource"}},
            routes: {type: "array", items: {type: "object", additionalProperties: true}},
            plugins: {type: "array", items: {type: "object", additionalProperties: true}},
            capabilities: {type: "array", items: {type: "string"}},
          },
        },
        Resource: {
          type: "object",
          required: ["id", "module", "name", "actions"],
          properties: {
            id: {type: "string"},
            module: {type: "string"},
            name: {type: "string"},
            label: {type: "string"},
            readOnly: {type: "boolean"},
            actions: {type: "array", items: {type: "object", additionalProperties: true}},
            permissions: {type: "array", items: {type: "string"}},
            schema: {type: "object", additionalProperties: true},
          },
        },
        Page: {
          type: "object",
          required: ["items"],
          properties: {
            items: {type: "array", items: {type: "object", additionalProperties: true}},
            total: {type: "integer"},
            nextCursor: {type: "string", nullable: true},
          },
        },
        Queue: {
          type: "object",
          properties: {
            name: {type: "string"},
            waiting: {type: "integer"},
            active: {type: "integer"},
            completed: {type: "integer"},
            failed: {type: "integer"},
            dlq: {type: "integer"},
          },
        },
        ReplayRequest: {
          type: "object",
          properties: {force: {type: "boolean"}, confirmation: {type: "boolean"}},
        },
        PlaygroundRunResult: {
          type: "object",
          properties: {run: {type: "object", additionalProperties: true}, output: {}},
        },
        SavedView: {
          type: "object",
          required: ["id", "resourceId", "name", "columns", "filters", "sort", "ownerId", "shared"],
          properties: {
            id: {type: "string"},
            resourceId: {type: "string"},
            name: {type: "string"},
            columns: {type: "array", items: {type: "string"}},
            filters: {type: "array", items: {type: "object", additionalProperties: true}},
            sort: {type: "array", items: {type: "object", additionalProperties: true}},
            ownerId: {type: "string"},
            tenantId: {type: "string", nullable: true},
            shared: {type: "boolean"},
            createdAt: {type: "string"},
          },
        },
        ManifestDiff: {type: "object", additionalProperties: true},
        RoutePipeline: {type: "object", additionalProperties: true},
        RequestTrace: {type: "object", additionalProperties: true},
        MetricsWindow: {type: "object", additionalProperties: true},
        StorageSnapshot: {type: "object", additionalProperties: true},
        DatabaseInspection: {type: "object", additionalProperties: true},
        DatabaseQueryRequest: {
          type: "object",
          required: ["sql"],
          properties: {
            sql: {type: "string"},
            params: {type: "array"},
            confirmation: {type: "boolean"},
            environment: {type: "string"},
          },
        },
        SeedPack: {type: "object", additionalProperties: true},
        ProjectSummary: {type: "object", additionalProperties: true},
      },
    },
  }
}

export const OPENAPI_CONTRACT_VERSION = CONTRACT_VERSION
