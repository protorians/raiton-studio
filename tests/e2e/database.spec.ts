import {describe, expect, it} from "bun:test"
import {MemoryDatabaseAdapter} from "../../source/adapters/memory/database.ts"
import {createTestApp} from "../helpers.ts"

function fixture() {
  return new MemoryDatabaseAdapter({
    orm: "drizzle",
    connectionEnv: "DATABASE_URL",
    dialect: "postgres",
    tables: [
      {
        name: "users",
        columns: [
          {name: "id", type: "uuid", nullable: false, primaryKey: true},
          {name: "email", type: "text", nullable: false},
          {name: "password_hash", type: "text", nullable: false},
        ],
        primaryKey: ["id"],
        foreignKeys: [],
        indexes: [],
        rowCount: 1,
      },
    ],
    rows: {
      users: [{id: "u1", email: "alice@example.test", password_hash: "fixture-hash"}],
    },
  })
}

describe("e2e database read-only", () => {
  it("introspects the schema, reads a paginated table with masking and refuses writes by default", async () => {
    const app = createTestApp({}, {database: fixture()})

    const schema = await (await app.api("/database/schema")).json()
    expect(schema.orm).toBe("drizzle")
    expect(schema.tables[0].maskedColumns).toContain("password_hash")
    expect(schema.connectionEnv).toBe("DATABASE_URL")
    expect(JSON.stringify(schema)).not.toContain("postgres://")

    const rows = await (await app.api("/database/tables/users/rows?limit=10")).json()
    expect(rows.items[0].password_hash).toBe("[MASKED]")
    expect(JSON.stringify(rows)).not.toContain("fixture-hash")

    const query = await app.api("/database/query", {body: {sql: "SELECT id, email FROM users LIMIT 1"}})
    expect(query.status).toBe(200)
    expect((await query.json()).mode).toBe("read")

    const write = await app.api("/database/query", {
      body: {sql: "UPDATE users SET email = 'b@example.test' WHERE id = 'u1'"},
    })
    expect(write.status).toBe(403)
    expect((await write.json()).code).toBe("STUDIO_DB_READ_ONLY")

    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.some((action) => action.action === "database.query" && action.decision === "allow")).toBe(true)
  })
})
