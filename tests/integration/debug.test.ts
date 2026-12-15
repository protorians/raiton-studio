import {describe, expect, it} from "bun:test"
import {MemoryDebugAdapter} from "../../source/adapters/memory/debug.ts"
import type {RequestTrace} from "../../source/types.ts"
import {createTestApp} from "../helpers.ts"

const traces: RequestTrace[] = [
  {
    requestId: "req-1",
    route: "POST /orders",
    method: "POST",
    status: 422,
    durationMs: 12,
    actorId: "actor-test",
    tenantId: null,
    timestamp: "2026-01-01T00:00:00.000Z",
    requestBody: {password: "fixture-password", amount: "abc"},
    responseBody: {error: true},
    timeline: [
      {name: "middleware", kind: "middleware", startMs: 0, durationMs: 1, status: "ok"},
      {
        name: "validation",
        kind: "validation",
        startMs: 1,
        durationMs: 5,
        status: "error",
        detail: "amount must be a number",
      },
    ],
    rootCause: "amount must be a number",
    expected: {amount: "number"},
    received: {amount: "string"},
    actions: ["Fix amount"],
    replayable: false,
    redacted: true,
    errorCode: "STUDIO_VALIDATION",
  },
  {
    requestId: "req-2",
    route: "GET /orders",
    method: "GET",
    status: 200,
    durationMs: 3,
    actorId: "actor-test",
    tenantId: null,
    timestamp: "2026-01-01T00:01:00.000Z",
    timeline: [],
    replayable: true,
    redacted: true,
  },
]

function debugApp() {
  const adapter = new MemoryDebugAdapter(traces)
  return {adapter, app: createTestApp({}, {debug: adapter})}
}

describe("US8 visual debug", () => {
  it("filters the request journal and redacts request bodies", async () => {
    const {app} = debugApp()
    const all = await (await app.api("/debug/requests")).json()
    expect(all).toHaveLength(2)
    const failed = await (await app.api("/debug/requests?status=422")).json()
    expect(failed).toHaveLength(1)
    expect(failed[0].requestId).toBe("req-1")
    expect(failed[0].requestBody.password).toBe("[REDACTED]")
    const byRoute = await (await app.api(`/debug/requests?route=${encodeURIComponent("GET /orders")}`)).json()
    expect(byRoute.some((trace: any) => trace.requestId === "req-2")).toBe(true)
  })

  it("explains the root cause with timeline and expected/received values", async () => {
    const {app} = debugApp()
    const explained = await (await app.api("/debug/explain/req-1")).json()
    expect(explained.rootCause).toBe("amount must be a number")
    expect(explained.expected).toEqual({amount: "number"})
    expect(explained.received).toEqual({amount: "string"})
    expect(explained.actions).toContain("Fix amount")
    expect(explained.timeline[1].status).toBe("error")
  })

  it("requires confirmation for a non-idempotent replay and audits it", async () => {
    const {app} = debugApp()
    const refused = await app.api("/debug/replay/req-1", {body: {}})
    expect(refused.status).toBe(409)
    expect((await refused.json()).code).toBe("STUDIO_REPLAY_UNSAFE")
    const forced = await app.api("/debug/replay/req-1", {body: {force: true}})
    expect(forced.status).toBe(200)
    const replay = await forced.json()
    expect(replay.requestId).not.toBe("req-1")
    expect(replay.correlationId).toBe("req-1")
    const actions = await app.kernel.services.store.adminActions.list()
    const allowed = actions.find((action) => action.action === "debug.replay" && action.decision === "allow")
    expect(allowed).toBeDefined()
  })

  it("replays an idempotent request without force", async () => {
    const {app} = debugApp()
    const response = await app.api("/debug/replay/req-2", {body: {}})
    expect(response.status).toBe(200)
  })

  it("records recent API requests in the journal with redacted bodies", async () => {
    const {app} = debugApp()
    await app.api("/session")
    const journal = await (await app.api("/debug/requests?route=GET%20/session")).json()
    expect(journal.length).toBeGreaterThan(0)
    expect(JSON.stringify(journal)).not.toContain("fixture-password")
  })

  it("requires the replay scope", async () => {
    const app = createTestApp({}, {debug: new MemoryDebugAdapter(traces), scopes: ["studio:inspect"]})
    const response = await app.api("/debug/replay/req-2", {body: {}})
    expect(response.status).toBe(403)
  })

  it("returns redacted log lines and requires the capability", async () => {
    const adapter = new MemoryDebugAdapter(traces)
    adapter.addLog({level: "info", message: "request handled", token: "fixture-log-secret"})
    const app = createTestApp({}, {debug: adapter})
    const response = await app.api("/debug/logs")
    expect(response.status).toBe(200)
    const logs = await response.json()
    expect(logs).toHaveLength(1)
    expect(logs[0].token).toBe("[REDACTED]")
    expect(JSON.stringify(logs)).not.toContain("fixture-log-secret")
    const disabled = createTestApp({capabilities: {debugTools: false}}, {debug: adapter})
    expect((await disabled.api("/debug/logs")).status).toBe(404)
  })
})
