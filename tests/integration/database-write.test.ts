import {describe, expect, it} from "bun:test"
import {MemoryDatabaseAdapter} from "../../source/adapters/memory/database.ts"
import {createTestApp} from "../helpers.ts"

function writeApp(scopes?: string[], environment = "test", config: Record<string, any> = {}) {
  const database = new MemoryDatabaseAdapter(
    {
      tables: [
        {
          name: "orders",
          columns: [
            {name: "id", type: "text", nullable: false},
            {name: "status", type: "text", nullable: false},
          ],
          primaryKey: ["id"],
          foreignKeys: [],
          indexes: [],
        },
      ],
      rows: {orders: [{id: "o1", status: "open"}]},
    },
    () => Date.parse("2026-01-01T00:00:00.000Z"),
    (input) => ({
      columns: [],
      rows: [],
      rowCount: 1,
      durationMs: 1,
      mode: /^\s*(insert|update|delete)/i.test(input.sql) ? "write" : "read",
    }),
  )
  return createTestApp(
    {database: {readOnly: false, allowWrite: true, maxRows: 100, timeoutMs: 1_000, ...config}},
    {
      database,
      environment,
      allowedWriteEnvironments: ["test"],
      scopes,
      ...{},
    },
  )
}

describe("database writes", () => {
  it("refuses writes when read-only by default", async () => {
    const app = createTestApp({}, {database: new MemoryDatabaseAdapter({tables: [], rows: {}})})
    const response = await app.api("/database/query", {
      body: {sql: "UPDATE orders SET status = 'paid' WHERE id = 'o1'"},
    })
    expect(response.status).toBe(403)
    expect((await response.json()).code).toBe("STUDIO_DB_READ_ONLY")
  })

  it("refuses writes without studio:db:write", async () => {
    const app = writeApp(["studio:db:read"])
    const response = await app.api("/database/query", {
      body: {sql: "UPDATE orders SET status = 'paid' WHERE id = 'o1'", confirmation: true},
    })
    expect(response.status).toBe(403)
    expect((await response.json()).code).toBe("STUDIO_DB_WRITE_FORBIDDEN")
  })

  it("refuses writes without explicit confirmation", async () => {
    const app = writeApp(["studio:db:write"])
    const response = await app.api("/database/query", {
      body: {sql: "UPDATE orders SET status = 'paid' WHERE id = 'o1'"},
    })
    expect(response.status).toBe(409)
    expect((await response.json()).code).toBe("STUDIO_CONFLICT")
  })

  it("refuses writes in a non-allowed environment", async () => {
    const app = writeApp(["studio:db:write"], "production")
    const response = await app.api("/database/query", {
      body: {sql: "UPDATE orders SET status = 'paid' WHERE id = 'o1'", confirmation: true},
    })
    expect(response.status).toBe(403)
    expect((await response.json()).code).toBe("STUDIO_DATABASE_FORBIDDEN")
  })

  it("executes a confirmed, authorized write and audits it", async () => {
    const app = writeApp(["studio:db:write"])
    const response = await app.api("/database/query", {
      body: {sql: "UPDATE orders SET status = 'paid' WHERE id = 'o1'", confirmation: true},
    })
    expect(response.status).toBe(200)
    const result = await response.json()
    expect(result.mode).toBe("write")
    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.some((action) => action.action === "database.write" && action.decision === "allow")).toBe(true)
    const audits = await app.kernel.services.store.queryAudits.list()
    expect(audits.some((audit) => audit.mode === "write" && audit.decision === "allow")).toBe(true)
  })

  it("audits denied write attempts", async () => {
    const app = writeApp(["studio:db:read"])
    await app.api("/database/query", {
      body: {sql: "DELETE FROM orders WHERE id = 'o1'", confirmation: true},
    })
    const audits = await app.kernel.services.store.queryAudits.list()
    expect(audits.some((audit) => audit.mode === "write" && audit.decision === "deny")).toBe(true)
  })
})
