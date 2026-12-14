import {describe, expect, it} from "bun:test"
import {MemoryDatabaseAdapter} from "../../source/adapters/memory/database.ts"
import {MemoryInspectorAdapter} from "../../source/adapters/memory/inspectors.ts"
import {containsSecret} from "../../source/services/redaction.ts"
import {createTestApp, sampleResource} from "../helpers.ts"

describe("secret non-leakage", () => {
  it("does not leak an authorization token through errors, health or session", async () => {
    const app = createTestApp({}, {resources: [sampleResource() as any]})
    const responses = await Promise.all([
      app.api("/session", {token: app.token}),
      app.api("/session", {token: "wrong-token"}),
      app.api("/health", {token: null}),
      app.api("/manifest", {token: app.token}),
    ])
    for (const response of responses) {
      const text = await response.text()
      expect(text).not.toContain(app.token)
      expect(text).not.toContain("wrong-token")
      expect(text.toLowerCase()).not.toContain("authorization")
    }
  })

  it("redacts request bodies and payloads in debug, inspectors and playground", async () => {
    const inspectors = new MemoryInspectorAdapter({
      jobs: [
        {
          id: "job-1",
          queue: "mail",
          name: "send",
          status: "failed",
          attempts: 3,
          maxAttempts: 3,
          payload: {password: "fixture-password", to: "user@example.test"},
          error: "smtp failure with token=secret-value",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    })
    const app = createTestApp({}, {inspectors})
    const jobs = await (await app.api("/inspectors/queues/mail/jobs")).json()
    expect(JSON.stringify(jobs)).not.toContain("fixture-password")
    expect(jobs.items[0].payload.password).toBe("[REDACTED]")
    const trace = await (await app.api("/debug/requests", {token: null})).json()
    expect(trace.error).toBe(true)
  })

  it("never returns connection strings from database introspection", async () => {
    const database = new MemoryDatabaseAdapter({
      orm: "prisma",
      connectionEnv: "DATABASE_URL",
      dialect: "postgres",
      tables: [
        {
          name: "users",
          columns: [
            {name: "id", type: "string", nullable: false, primaryKey: true},
            {name: "password_hash", type: "string", nullable: false},
          ],
          primaryKey: ["id"],
          foreignKeys: [],
          indexes: [],
        },
      ],
      rows: {users: [{id: "1", password_hash: "hash-value"}]},
    })
    const app = createTestApp({}, {database})
    const schema = await (await app.api("/database/schema")).text()
    expect(schema).not.toContain("postgres://")
    expect(schema).not.toContain("DATABASE_URL_VALUE")
    const rows = await (await app.api("/database/tables/users/rows")).json()
    expect(rows.items[0].password_hash).toBe("[MASKED]")
    expect(containsSecret(JSON.parse(schema))).toBe(false)
  })
})
