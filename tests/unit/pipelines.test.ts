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
})
