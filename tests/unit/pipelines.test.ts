import {describe, expect, it} from "bun:test"
import {diffContracts, hashContract} from "../../source/services/contract-diff.ts"
import {buildEcosystemSnapshot} from "../../source/services/ecosystem.ts"
import {createTestApp} from "../helpers.ts"

const pipelines = [
  {
    routeId: "GET /orders",
    controller: "OrdersController",
    handler: "list",
    middleware: [{name: "requestId", kind: "middleware" as const, durationMs: 1}],
    guards: [{name: "auth", kind: "guard" as const, durationMs: 1}],
    validation: [{name: "query", kind: "validation" as const, durationMs: 1}],
    cache: {name: "response-cache", kind: "cache" as const, durationMs: 0},
    events: ["OrderListed"],
    jobs: ["audit"],
    origin: "scan" as const,
  },
]

describe("pipeline and ecosystem builders", () => {
  it("returns route pipelines and a detailed timeline", async () => {
    const app = createTestApp({}, {pipelines, manifest: {plugins: [{name: "orders-plugin", origin: "package"}]}})
    const routes = await (await app.api("/pipelines/routes")).json()
    expect(routes).toHaveLength(1)
    const pipeline = await (await app.api(`/pipelines/routes/${encodeURIComponent("GET /orders")}/pipeline`)).json()
    expect(pipeline.middleware[0].name).toBe("requestId")
    const timeline = await (await app.api(`/pipelines/routes/${encodeURIComponent("GET /orders")}/timeline`)).json()
    expect(timeline.timeline.map((step: any) => step.kind)).toEqual([
      "middleware",
      "guard",
      "validation",
      "cache",
      "handler",
      "event",
      "job",
    ])
  })

  it("builds a graph with plugins and filters", async () => {
    const app = createTestApp({}, {pipelines, manifest: {plugins: [{name: "orders-plugin", origin: "package"}]}})
    const graph = await (await app.api("/pipelines/graph")).json()
    expect(graph.nodes.some((node: any) => node.type === "handler")).toBe(true)
    expect(graph.nodes.some((node: any) => node.type === "plugin" && node.label === "orders-plugin")).toBe(true)
    const filtered = await (await app.api("/pipelines/graph?kind=route")).json()
    expect(filtered.nodes.every((node: any) => node.type === "route")).toBe(true)
  })

  it("enriches pipeline graph nodes and edges with detection details", async () => {
    const app = createTestApp(
      {},
      {
        pipelines: [
          {
            ...pipelines[0]!,
            source: "orders.controller.ts",
            inputSchema: {
              type: "object",
              required: ["status"],
              properties: {status: {type: "string"}, limit: {type: "number"}},
            },
            outputSchema: {type: "array", properties: {items: {type: "object"}}},
          },
        ],
        manifest: {
          plugins: [{name: "orders-plugin", origin: "package", version: "1.0.0"}],
          hooks: [{name: "onStart", phase: "start", priority: 10}],
          queues: ["mail"],
          events: [{name: "OrderArchived", version: 1}],
          resources: [
            {
              id: "orders.order",
              module: "orders",
              name: "order",
              label: "Order",
              readOnly: false,
              actions: [{name: "list"}, {name: "create"}],
              permissions: ["studio:read"],
              schema: {type: "object", required: ["id"], properties: {id: {type: "string"}}},
            },
          ],
        } as any,
      },
    )
    const graph = await (await app.api("/pipelines/graph")).json()
    const route = graph.nodes.find((node: any) => node.type === "route")
    expect(route.metadata).toMatchObject({
      routeId: "GET /orders",
      method: "GET",
      path: "/orders",
      controller: "OrdersController",
      handler: "list",
      source: "orders.controller.ts",
      hasInputSchema: true,
      hasOutputSchema: true,
      hasCache: true,
      eventCount: 1,
      jobCount: 1,
    })
    expect(route.metadata.inputSchema).toEqual({
      type: "object",
      required: ["status"],
      fields: ["status", "limit"],
    })
    const middleware = graph.nodes.find((node: any) => node.type === "middleware")
    expect(middleware.metadata).toMatchObject({
      routeId: "GET /orders",
      step: "requestId",
      kind: "middleware",
      order: 1,
      durationMs: 1,
    })
    expect(middleware.module).toBe("scan")
    const controller = graph.nodes.find((node: any) => node.type === "controller")
    expect(controller).toMatchObject({label: "OrdersController", metadata: {routes: ["GET /orders"]}})
    const handler = graph.nodes.find((node: any) => node.type === "handler")
    expect(
      graph.edges.some(
        (edge: any) => edge.source === handler.id && edge.target === controller.id && edge.kind === "owns",
      ),
    ).toBe(true)
    expect(
      graph.edges.some(
        (edge: any) =>
          edge.source === handler.id &&
          edge.kind === "triggers" &&
          graph.nodes.find((node: any) => node.id === edge.target)?.label === "OrderListed",
      ),
    ).toBe(true)
    expect(
      graph.edges.some(
        (edge: any) =>
          edge.source === handler.id &&
          edge.kind === "triggers" &&
          graph.nodes.find((node: any) => node.id === edge.target)?.label === "audit",
      ),
    ).toBe(true)
    expect(graph.nodes.some((node: any) => node.type === "controller")).toBe(true)
    const plugin = graph.nodes.find((node: any) => node.type === "plugin")
    expect(plugin.metadata).toMatchObject({pluginName: "orders-plugin", origin: "package", version: "1.0.0"})
    expect(graph.nodes.find((node: any) => node.type === "hook")).toMatchObject({
      label: "onStart",
      metadata: {phase: "start", priority: 10},
    })
    expect(graph.nodes.find((node: any) => node.type === "queue")).toMatchObject({label: "mail"})
    expect(graph.nodes.some((node: any) => node.type === "event" && node.label === "OrderArchived")).toBe(true)
    expect(graph.nodes.find((node: any) => node.type === "module")).toMatchObject({label: "orders"})
    const resource = graph.nodes.find((node: any) => node.type === "resource")
    expect(resource.metadata).toMatchObject({
      module: "orders",
      readOnly: false,
      actions: ["list", "create"],
      schema: {type: "object", required: ["id"], fields: ["id"]},
    })
    expect(graph.edges.some((edge: any) => edge.kind === "exposes")).toBe(true)
    expect(graph.stats.routes).toBe(1)
    expect(graph.stats.byType.plugin).toBe(1)
  })

  it("exposes plugins and ecosystem diagnostics", async () => {
    const app = createTestApp(
      {},
      {pipelines, manifest: {plugins: [{name: "orders-plugin"}], hooks: ["onStart"], queues: ["mail"]}},
    )
    const plugins = await (await app.api("/pipelines/plugins")).json()
    expect(plugins[0].name).toBe("orders-plugin")
    const ecosystem = await (await app.api("/pipelines/ecosystem")).json()
    expect(ecosystem.hooks).toEqual(["onStart"])
    expect(ecosystem.queues).toEqual(["mail"])
  })

  it("returns 404 for an unknown route pipeline", async () => {
    const app = createTestApp({}, {pipelines})
    const response = await app.api("/pipelines/routes/GET%20%2Fmissing/pipeline")
    expect(response.status).toBe(404)
  })

  it("computes deterministic contract diffs and detects breaking changes", () => {
    const before = {
      type: "object",
      required: ["id", "email"],
      properties: {id: {type: "string"}, email: {type: "string"}},
    }
    const after = {
      type: "object",
      required: ["id"],
      properties: {id: {type: "number"}, phone: {type: "string"}},
    }
    const diff = diffContracts("GET /users", before, after)
    expect(diff.beforeHash).toBe(hashContract(before))
    expect(diff.beforeHash).not.toBe(diff.afterHash)
    expect(diff.breaking).toBe(true)
    expect(diff.changes.some((change) => change.path === "email" && change.kind === "removed")).toBe(true)
    expect(diff.changes.some((change) => change.path === "id" && change.breaking)).toBe(true)
  })

  it("builds an ecosystem snapshot", () => {
    const snapshot = buildEcosystemSnapshot({plugins: [{name: "p"}], hooks: ["h"], modules: ["orders"]})
    expect(snapshot.plugins).toHaveLength(1)
    expect(snapshot.modules).toEqual(["orders"])
    expect(snapshot.generatedAt).toMatch(/Z$/)
  })

  it("diffs the manifest and route contracts against the last baseline", async () => {
    const app = createTestApp(
      {},
      {
        pipelines: [
          {
            ...pipelines[0]!,
            inputSchema: {
              type: "object",
              required: ["id"],
              properties: {id: {type: "string"}},
            },
          },
        ],
        manifest: {
          plugins: [{name: "orders-plugin"}],
          hooks: ["onStart"],
          queues: ["mail"],
          contracts: {
            "GET /orders": {
              input: {
                type: "object",
                required: ["id"],
                properties: {id: {type: "string"}},
              },
            },
          },
        },
      },
    )
    const initial = await (await app.api("/pipelines/diff")).json()
    expect(initial.contracts).toEqual([])
    expect(initial.breaking).toBe(false)

    app.kernel.services.setPipelines([
      {
        ...pipelines[0]!,
        inputSchema: {
          type: "object",
          required: ["id"],
          properties: {id: {type: "number"}},
        },
      },
      {
        routeId: "POST /orders",
        controller: "OrdersController",
        handler: "create",
        middleware: [],
        guards: [],
        validation: [],
        events: [],
        jobs: [],
        origin: "bridge",
      },
    ])
    app.kernel.services.manifest.setSource({
      routes: [{id: "GET /orders", input: {type: "object", properties: {id: {type: "number"}}}}],
      plugins: [{name: "orders-plugin"}, {name: "billing-plugin"}],
      resources: [{id: "orders.order"} as any],
      hooks: ["onStart", "onStop"],
      queues: ["mail", "payments"],
      contracts: {
        "GET /orders": {input: {type: "object", properties: {id: {type: "number"}}}},
      },
    })
    const diff = await (await app.api("/pipelines/diff")).json()
    expect(diff.breaking).toBe(true)
    expect(diff.routes.added).toContain("POST /orders")
    expect(diff.plugins.added).toEqual(["billing-plugin"])
    expect(diff.resources.added).toEqual(["orders.order"])
    expect(diff.hooks.added).toEqual(["onStop"])
    expect(diff.queues.added).toEqual(["payments"])
    expect(diff.contracts.some((contract: any) => contract.routeId === "GET /orders" && contract.breaking)).toBe(true)

    const snapshot = await app.api("/pipelines/snapshot", {body: {}})
    expect(snapshot.status).toBe(200)
    const reset = await (await app.api("/pipelines/diff")).json()
    expect(reset.breaking).toBe(false)
    expect(reset.routes.added).toEqual([])
    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.some((action) => action.action === "pipelines.snapshot")).toBe(true)
  })

  it("exposes the diff through MCP studio.pipeline", async () => {
    const app = createTestApp({}, {pipelines})
    const {createMcpServer} = await import("../../source/mcp/tools.ts")
    const mcp = createMcpServer(app.kernel.services)
    const result = await mcp.call("studio.pipeline", {view: "diff"}, {principal: app.principal})
    const diff = (result.content[0] as any).json
    expect(diff.breaking).toBe(false)
    expect(Array.isArray(diff.contracts)).toBe(true)
  })
})
