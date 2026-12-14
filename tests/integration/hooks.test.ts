import {describe, expect, it} from "bun:test"
import {MemoryStudioStore} from "../../source/adapters/memory/store.ts"
import {AuditService} from "../../source/services/audit.ts"
import type {VaultHooks} from "../../source/services/vault-hooks.ts"
import {createTestApp, sampleResource} from "../helpers.ts"

describe("US5 vault, compliance and agents hooks", () => {
  it("encrypts and decrypts classified fields through the vault hook", async () => {
    const app = createTestApp({}, {resources: [sampleResource() as any]})
    const vault: VaultHooks = {
      name: "fixture-vault",
      encrypt: (value) => `enc:${String(value)}`,
      decrypt: (value) => String(value).replace(/^enc:/, ""),
      blindIndex: (value) => `idx:${value.length}`,
    }
    app.kernel.services.vault.use(vault)
    app.kernel.registerResource({
      resource: {
        id: "users.user",
        module: "users",
        name: "user",
        label: "User",
        readOnly: false,
        actions: [{name: "list", kind: "list"}],
        permissions: ["studio:read"],
      },
      sensitiveFields: ["password"],
    })
    const created = await (
      await app.api("/resources/users/user/items", {body: {password: "hunter2", name: "Alice"}})
    ).json()
    expect(created.password).toBe("hunter2")
    // The stored record is encrypted at rest in the repository.
    const stored = await app.kernel.services.resourceRecords.get("users.user", created.id)
    expect(stored?.password).toBe("enc:hunter2")
    const read = await (await app.api(`/resources/users/user/items/${created.id}`)).json()
    expect(read.password).toBe("hunter2")
    expect(await vault.blindIndex?.("hunter2")).toBe("idx:7")
  })

  it("records compliance evidence for every audit proof", async () => {
    const store = new MemoryStudioStore()
    const evidence: Array<Record<string, unknown>> = []
    const {ComplianceHookRegistry} = await import("../../source/services/compliance-hooks.ts")
    const compliance = new ComplianceHookRegistry()
    compliance.use({
      name: "fixture-compliance",
      recordEvidence: (entry) => {
        evidence.push(entry)
      },
      retentionPolicy: () => ({days: 90, action: "delete"}),
    })
    const audit = new AuditService(
      store.adminActions,
      async () => {},
      () => Date.parse("2026-01-01T00:00:00.000Z"),
      compliance,
    )
    await audit.record({
      action: "crud.create",
      target: "orders.order",
      actorId: "alice",
      tenantId: "acme",
      requestId: "req-1",
    })
    expect(evidence).toHaveLength(1)
    expect(evidence[0]).toMatchObject({kind: "admin-action", action: "crud.create", actorId: "alice", tenantId: "acme"})
    expect(compliance.listEvidence()).toHaveLength(1)
    expect(await compliance.active.retentionPolicy?.("orders")).toEqual({days: 90, action: "delete"})
  })

  it("exposes tools and embeddings to agents without coupling the core to a provider", async () => {
    const app = createTestApp()
    app.kernel.services.agentsHooks.use({
      name: "fixture-agents",
      tools: () => [
        {name: "custom.tool", description: "Custom tool", scopes: ["studio:read"], inputSchema: {type: "object"}},
      ],
      embeddings: () => [{collection: "studio.orders", description: "Orders", scopes: ["studio:query"]}],
    })
    const tools = await app.kernel.services.agentsHooks.tools()
    expect(tools.some((tool) => tool.name === "studio.resources")).toBe(true)
    expect(tools.some((tool) => tool.name === "custom.tool")).toBe(true)
    const embeddings = await app.kernel.services.agentsHooks.embeddings()
    expect(embeddings).toEqual([{collection: "studio.orders", description: "Orders", scopes: ["studio:query"]}])
  })
})
