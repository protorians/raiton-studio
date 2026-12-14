import {describe, expect, it} from "bun:test"
import {createMcpServer} from "../../source/mcp/tools.ts"
import {createTestApp, sampleResource} from "../helpers.ts"

describe("MCP scopes and audit", () => {
  it("exposes the documented tools with declared scopes", () => {
    const app = createTestApp()
    const mcp = createMcpServer(app.kernel.services)
    const names = mcp.listTools().map((tool) => tool.name)
    for (const name of [
      "studio.resources",
      "studio.query",
      "studio.inspect",
      "studio.playground",
      "studio.pipeline",
      "studio.observe",
      "studio.database",
      "studio.replay",
    ]) {
      expect(names).toContain(name)
    }
    const tools = mcp.listTools()
    expect(tools.every((tool) => tool.scopes.length > 0 && tool.inputSchema.type === "object")).toBe(true)
  })

  it("refuses a call without the required scope and audits the refusal", async () => {
    const app = createTestApp({}, {resources: [sampleResource() as any], scopes: ["studio:read"]})
    const mcp = createMcpServer(app.kernel.services)
    const principal = {actorId: "actor-test", tenantId: null, scopes: ["studio:read"]}
    await expect(
      mcp.call("studio.database", {action: "schema"}, {principal, requestId: "req-mcp"}),
    ).rejects.toMatchObject({code: "STUDIO_PERMISSION_DENIED"})
    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.some((action) => action.action === "mcp:studio.database" && action.decision === "deny")).toBe(true)
  })

  it("does not let input grant additional scopes", async () => {
    const app = createTestApp({}, {resources: [sampleResource() as any]})
    const mcp = createMcpServer(app.kernel.services)
    const principal = {actorId: "actor-test", tenantId: null, scopes: ["studio:replay"]}
    await expect(
      mcp.call("studio.database", {action: "schema", scopes: "studio:db:read studio:admin"}, {principal}),
    ).rejects.toMatchObject({code: "STUDIO_PERMISSION_DENIED"})
  })

  it("rate limits repeated calls and audits the refusal", async () => {
    const app = createTestApp()
    const mcp = createMcpServer(app.kernel.services, {maxCallsPerMinute: 2})
    const context = {principal: app.principal, requestId: "req-rate"}
    await mcp.call("studio.resources", {}, context)
    await mcp.call("studio.resources", {}, context)
    await expect(mcp.call("studio.resources", {}, context)).rejects.toMatchObject({code: "STUDIO_RATE_LIMITED"})
    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.some((action) => action.action === "mcp:studio.resources" && action.decision === "deny")).toBe(true)
  })

  it("capsabilities gate MCP tools like HTTP surfaces", async () => {
    const app = createTestApp({capabilities: {database: false}})
    const mcp = createMcpServer(app.kernel.services)
    await expect(mcp.call("studio.database", {action: "schema"}, {principal: app.principal})).rejects.toMatchObject({
      code: "STUDIO_CAPABILITY_DISABLED",
    })
  })
})
