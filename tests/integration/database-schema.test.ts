import {describe, expect, it} from "bun:test"
import {MemoryDatabaseAdapter} from "../../source/adapters/memory/database.ts"
import {createTestApp} from "../helpers.ts"

function databaseFixture() {
  return new MemoryDatabaseAdapter({
    orm: "drizzle",
    connectionEnv: "DATABASE_URL",
    dialect: "postgres",
    tables: [
      {
        name: "users",
        columns: [
          {name: "id", type: "uuid", nullable: false, primaryKey: true, unique: true},
          {name: "email", type: "text", nullable: false},
          {name: "password_hash", type: "text", nullable: false},
        ],
        primaryKey: ["id"],
        foreignKeys: [],
        indexes: [{name: "users_email_idx", columns: ["email"], unique: true}],
        rowCount: 2,
        sizeBytes: 4096,
      },
      {
        name: "orders",
        columns: [
          {name: "id", type: "uuid", nullable: false, primaryKey: true},
          {name: "user_id", type: "uuid", nullable: false},
          {name: "amount", type: "numeric", nullable: false},
          {name: "status", type: "text", nullable: false},
        ],
        primaryKey: ["id"],
        foreignKeys: [{column: "user_id", referencesTable: "users", referencesColumn: "id"}],
        indexes: [],
        rowCount: 3,
        sizeBytes: 8192,
      },
    ],
    rows: {
      users: [
        {id: "u1", email: "a@example.test", password_hash: "hash-a"},
        {id: "u2", email: "b@example.test", password_hash: "hash-b"},
      ],
      orders: [
        {id: "o1", user_id: "u1", amount: 10, status: "open"},
        {id: "o2", user_id: "u1", amount: 30, status: "paid"},
        {id: "o3", user_id: "u2", amount: 20, status: "open"},
      ],
    },
  })
}

describe("US10 database introspection", () => {
  it("introspects tables, columns, relations, indexes and sizes", async () => {
    const app = createTestApp({}, {database: databaseFixture()})
    const schema = await (await app.api("/database/schema")).json()
    expect(schema.orm).toBe("drizzle")
    expect(schema.dialect).toBe("postgres")
    const users = schema.tables.find((table: any) => table.name === "users")
    expect(users.indexes[0]).toEqual({name: "users_email_idx", columns: ["email"], unique: true})
    expect(users.maskedColumns).toContain("password_hash")
    const orders = schema.tables.find((table: any) => table.name === "orders")
    expect(orders.foreignKeys[0]).toMatchObject({column: "user_id", referencesTable: "users"})
  })

  it("paginates, sorts and filters rows server-side with masking", async () => {
    const app = createTestApp({}, {database: databaseFixture()})
    const users = await (await app.api("/database/tables/users/rows?limit=1")).json()
    expect(users.total).toBe(2)
    expect(users.items).toHaveLength(1)
    expect(users.items[0].password_hash).toBe("[MASKED]")
    const orders = await (
      await app.api(
        `/database/tables/orders/rows?sort=amount:desc&filter=${encodeURIComponent(
          JSON.stringify([{field: "status", operator: "eq", value: "open"}]),
        )}`,
      )
    ).json()
    expect(orders.items.map((row: any) => row.amount)).toEqual([20, 10])
  })

  it("executes a read-only guarded query and audits it", async () => {
    const app = createTestApp({}, {database: databaseFixture()})
    const response = await app.api("/database/query", {body: {sql: "SELECT * FROM orders LIMIT 2"}})
    expect(response.status).toBe(200)
    const result = await response.json()
    expect(result.rowCount).toBe(2)
    expect(result.mode).toBe("read")
    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.some((action) => action.action === "database.query" && action.decision === "allow")).toBe(true)
    const audits = await app.kernel.services.store.queryAudits.list()
    expect(audits).toHaveLength(1)
    expect(audits[0]?.sqlHash).toBeTruthy()
    expect(audits[0]?.sqlPreview.length).toBeLessThanOrEqual(160)
  })

  it("explains a query and exports a table", async () => {
    const app = createTestApp({}, {database: databaseFixture()})
    const plan = await (await app.api("/database/explain", {body: {sql: "SELECT * FROM users"}})).json()
    expect(plan.plan).toContain("MEMORY SCAN")
    const exportResult = await (await app.api("/database/export", {body: {table: "orders", limit: 2}})).json()
    expect(exportResult.rowCount).toBe(2)
    expect(exportResult.rows[0].password_hash ?? "not-present").not.toBe("hash-a")
  })

  it("returns 404 when no ORM or inspector is available", async () => {
    const app = createTestApp()
    const response = await app.api("/database/schema")
    expect(response.status).toBe(404)
  })

  it("requires studio:db:read", async () => {
    const app = createTestApp({}, {database: databaseFixture(), scopes: ["studio:read"]})
    const response = await app.api("/database/schema")
    expect(response.status).toBe(403)
  })
})
