import {describe, expect, it} from "bun:test"
import {createGraphqlResolvers, executeGraphql} from "../../source/graphql/resolvers.ts"
import {createMcpServer} from "../../source/mcp/tools.ts"
import {createTestApp, sampleResource} from "../helpers.ts"

describe("US4 surface parity", () => {
  it("executes the same action through REST, CQRS, MCP and GraphQL", async () => {
    const app = createTestApp({}, {resources: [sampleResource() as any]})
    const created = await (
      await app.api("/resources/orders/order/items", {body: {reference: "S-1", amount: 12}})
    ).json()
    const rest = await (await app.api("/resources/orders/order/items")).json()
    const cqrs = await app.kernel.services.bus.execute({
      action: "orders.order.list",
      input: {limit: 50},
      principal: app.principal,
    })
    const mcp = createMcpServer(app.kernel.services)
    const mcpResult = await mcp.call("studio.query", {module: "orders", resource: "order"}, {principal: app.principal})
    const mcpPage = mcpResult.content[0]?.json as any
    const schema = createGraphqlResolvers(app.kernel.services)
    const graphql = await executeGraphql(
      '{ resourceItems(module: "orders", resource: "order") }',
      {},
      {principal: app.principal},
      schema,
    )
    const graphqlPage = (graphql.data as any).resourceItems
    expect((rest.items[0] as any).id).toBe(created.id)
    expect((cqrs as any).items[0].id).toBe(created.id)
    expect(mcpPage.items[0].id).toBe(created.id)
    expect(graphqlPage.items[0].id).toBe(created.id)
  })

  it("returns the same stable error code across surfaces for a missing resource", async () => {
    const app = createTestApp({}, {resources: [sampleResource() as any]})
    const restResponse = await app.api("/resources/orders/missing/items")
    const restError = await restResponse.json()
    const mcp = createMcpServer(app.kernel.services)
    await expect(
      mcp.call("studio.query", {module: "orders", resource: "missing"}, {principal: app.principal}),
    ).rejects.toMatchObject({code: restError.code})
    await expect(
      app.kernel.services.bus.execute({action: "orders.missing.list", input: {}, principal: app.principal}),
    ).rejects.toMatchObject({code: restError.code})
  })

  it("raises the same errors for a refused GraphQL field", async () => {
    const app = createTestApp({capabilities: {inspectors: false}})
    const schema = createGraphqlResolvers(app.kernel.services)
    await expect(executeGraphql("{ queues }", {}, {principal: app.principal}, schema)).rejects.toMatchObject({
      code: "STUDIO_CAPABILITY_DISABLED",
    })
  })

  it("exposes the MCP bridge over HTTP with the same tools", async () => {
    const app = createTestApp({}, {resources: [sampleResource() as any]})
    const tools = await (await app.api("/mcp/tools")).json()
    expect(tools.tools.some((tool: any) => tool.name === "studio.resources")).toBe(true)
    const called = await app.api("/mcp/call", {body: {name: "studio.resources", input: {}}})
    expect(called.status).toBe(200)
    const payload = await called.json()
    expect(payload.content[0].json.resources).toHaveLength(1)
  })
})
