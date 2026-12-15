import {describe, expect, it} from "bun:test"
import {createTestApp} from "../helpers.ts"

const basePipeline = {
  routeId: "GET /orders",
  controller: "OrdersController",
  handler: "list",
  middleware: [{name: "requestId", kind: "middleware" as const, durationMs: 1}],
  guards: [{name: "auth", kind: "guard" as const, durationMs: 1}],
  validation: [{name: "query", kind: "validation" as const, durationMs: 1}],
  events: ["OrderListed"],
  jobs: ["audit"],
  origin: "scan" as const,
}

describe("e2e pipelines", () => {
  it("shows a route pipeline and timeline, captures a baseline and reports manifest drift", async () => {
    const app = createTestApp(
      {},
      {
        pipelines: [basePipeline],
        manifest: {plugins: [{name: "orders-plugin", origin: "package"}]},
      },
    )

    const routes = await (await app.api("/pipelines/routes")).json()
    expect(routes).toHaveLength(1)
    const timeline = await (await app.api(`/pipelines/routes/${encodeURIComponent("GET /orders")}/timeline`)).json()
    expect(timeline.timeline.map((step: any) => step.kind)).toContain("handler")

    const graph = await (await app.api("/pipelines/graph")).json()
    expect(graph.nodes.some((node: any) => node.label === "orders-plugin")).toBe(true)

    const snapshot = await app.api("/pipelines/snapshot", {body: {}})
    expect(snapshot.status).toBe(200)
    expect((await snapshot.json()).capturedAt).toBeDefined()

    app.kernel.setPipelines([
      basePipeline,
      {
        ...basePipeline,
        routeId: "POST /orders",
        handler: "create",
        guards: [{name: "auth", kind: "guard" as const, durationMs: 1}],
      },
    ])
    const diff = await (await app.api("/pipelines/diff")).json()
    expect(diff.routes.added).toContain("POST /orders")
    expect(diff.baselineAt).toBeDefined()
  })
})
